import { afterEach, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from '../server/app';
import { openDb } from '../server/db';
import { checkBatch } from '../src/lib/verify/check';
import type { Batch } from '../src/types';

// A real 1x1 PNG, so the image check sees genuine bytes.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const PASSWORD = 'correct horse battery';

class Client {
  cookie = '';
  constructor(public base: string) {}
  async req(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(this.base + path, {
      method,
      headers: { 'content-type': 'application/json', ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = /^sid=([^;]+)/.exec(set) ? `sid=${/^sid=([^;]+)/.exec(set)![1]}` : '';
    const text = await res.text();
    let json: any;
    try { json = JSON.parse(text); } catch { /* binary or empty */ }
    return { status: res.status, body: json, res };
  }
  get = (p: string) => this.req('GET', p);
  post = (p: string, b?: unknown, h?: Record<string, string>) => this.req('POST', p, b ?? {}, h);
  patch = (p: string, b: unknown) => this.req('PATCH', p, b);
  del = (p: string) => this.req('DELETE', p);
}

const servers: Server[] = [];
afterEach(() => { while (servers.length) servers.pop()!.close(); });

/** Fresh server and database, with one admin, one supervisor and two collectors, all signed in. */
async function boot() {
  const app = createApp(openDb(':memory:'));
  const server = await new Promise<Server>((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const anon = new Client(base);
  const admin = new Client(base);
  expect((await admin.post('/api/auth/setup', { email: 'admin@x.test', name: 'Ada Admin', password: PASSWORD, loadSampleData: true })).status).toBe(201);
  const make = async (email: string, name: string, role: string) => {
    const created = await admin.post('/api/users', { email, name, role, password: PASSWORD });
    expect(created.status).toBe(201);
    const c = new Client(base);
    expect((await c.post('/api/auth/login', { email, password: PASSWORD })).status).toBe(200);
    return { client: c, id: created.body.user.id as number };
  };
  const sup = await make('sup@x.test', 'Sam Supervisor', 'supervisor');
  const col = await make('col@x.test', 'Wanjiru Collector', 'collector');
  const col2 = await make('col2@x.test', 'Otieno Collector', 'collector');
  return { base, anon, admin, sup: sup.client, col: col.client, colId: col.id, col2: col2.client, col2Id: col2.id };
}

const complete = (c: Client, id: string, over: Record<string, unknown> = {}) =>
  c.post(`/api/collections/${id}/complete`, { weightKg: 12.5, binCode: 'B001', photo: PNG, location: { lat: -1.2833, lng: 36.8219, accuracy: 8 }, ...over });

describe('sign-in and setup', () => {
  it('setup works once, then is closed', async () => {
    const { anon } = await boot();
    const again = await anon.post('/api/auth/setup', { email: 'evil@x.test', name: 'Eve', password: PASSWORD });
    expect(again.status).toBe(409);
    expect((await anon.get('/api/auth/status')).body.needsSetup).toBe(false);
  });

  it('rejects a short password, bad credentials, and locks out repeated failures', async () => {
    const { anon, admin } = await boot();
    expect((await admin.post('/api/users', { email: 'a@x.test', name: 'A', role: 'collector', password: 'short' })).status).toBe(400);
    for (let i = 0; i < 8; i++) expect((await anon.post('/api/auth/login', { email: 'admin@x.test', password: 'wrong-password' })).status).toBe(401);
    // The right password is refused too once the limit is hit.
    expect((await anon.post('/api/auth/login', { email: 'admin@x.test', password: PASSWORD })).status).toBe(429);
  });

  it('never returns password hashes', async () => {
    const { admin } = await boot();
    expect(JSON.stringify((await admin.get('/api/users')).body)).not.toMatch(/pass|scrypt|:[0-9a-f]{32}/i);
  });

  it('logout ends the session', async () => {
    const { col } = await boot();
    expect((await col.get('/api/auth/me')).status).toBe(200);
    await col.post('/api/auth/logout');
    expect((await col.get('/api/auth/me')).status).toBe(401);
  });

  it('refuses a write that names another site as its origin', async () => {
    const { admin } = await boot();
    const r = await admin.post('/api/bins', { name: 'X' }, { origin: 'http://evil.example' });
    expect(r.status).toBe(403);
  });
});

describe('roles', () => {
  it('requires sign-in', async () => {
    const { anon } = await boot();
    expect((await anon.get('/api/state')).status).toBe(401);
    expect((await anon.post('/api/bins', {})).status).toBe(401);
  });

  it('keeps each role to its own actions', async () => {
    const { col, sup, admin } = await boot();
    const bin = { name: 'N', location: 'L', county: 'C', category: 'General', fillLevel: 10 };
    expect((await col.post('/api/bins', bin)).status).toBe(403);
    expect((await sup.post('/api/bins', bin)).status).toBe(403);
    expect((await admin.post('/api/bins', bin)).status).toBe(201);
    expect((await col.get('/api/users')).status).toBe(403);
    expect((await sup.get('/api/users')).status).toBe(403);
    expect((await sup.post('/api/users', { email: 'z@x.test', name: 'Z', role: 'admin', password: PASSWORD })).status).toBe(403);
    expect((await col.post('/api/bins/B001/fill', { fillLevel: 0 })).status).toBe(403);
    expect((await sup.post('/api/bins/B001/fill', { fillLevel: 0 })).status).toBe(200);
    expect((await sup.patch('/api/settings', { demoMode: false })).status).toBe(403);
    expect((await col.post('/api/bins/simulate')).status).toBe(403);
    expect((await sup.post('/api/bins/simulate')).status).toBe(200);
    expect((await col.post('/api/batches/seal', { day: '2026-12-13' })).status).toBe(403);
  });

  it('shows a collector only their own tasks, and no reports or batches', async () => {
    const { admin, sup, col, col2, colId, col2Id } = await boot();
    const when = new Date().toISOString();
    await sup.post('/api/collections', { binId: 'B001', collectorUserId: colId, scheduledDate: when });
    await sup.post('/api/collections', { binId: 'B002', collectorUserId: col2Id, scheduledDate: when });
    const mine = (await col.get('/api/state')).body;
    expect(mine.collections).toHaveLength(1);
    expect(mine.collections[0].binId).toBe('B001');
    expect(mine.reports).toEqual([]);
    expect(mine.batches).toEqual([]);
    expect(JSON.stringify(mine)).not.toContain('Otieno');
    expect((await admin.get('/api/state')).body.collections).toHaveLength(2);
    expect((await col2.get('/api/state')).body.collections[0].binId).toBe('B002');
  });

  it('takes effect straight away when a user is deactivated or changes role', async () => {
    const { admin, col, colId } = await boot();
    await admin.patch(`/api/users/${colId}`, { role: 'supervisor' });
    expect((await col.get('/api/auth/me')).status).toBe(401);
    const second = await admin.get('/api/users');
    expect(second.body.users.find((u: any) => u.id === colId).role).toBe('supervisor');
    await admin.patch(`/api/users/${colId}`, { active: false });
    const login = await new Client(admin.base).post('/api/auth/login', { email: 'col@x.test', password: PASSWORD });
    expect(login.status).toBe(401);
  });

  it('will not let an admin lock everyone out', async () => {
    const { admin } = await boot();
    const me = (await admin.get('/api/auth/me')).body.user;
    expect((await admin.patch(`/api/users/${me.id}`, { active: false })).status).toBe(400);
    expect((await admin.patch(`/api/users/${me.id}`, { role: 'collector' })).status).toBe(400);
  });
});

describe('collections, review and batches', () => {
  async function scheduled() {
    const ctx = await boot();
    await ctx.admin.patch('/api/settings', { demoMode: false });
    const created = await ctx.sup.post('/api/collections', { binId: 'B001', collectorUserId: ctx.colId, scheduledDate: new Date().toISOString() });
    return { ...ctx, id: created.body.id as string };
  }

  it('only the assigned collector can complete a task, and the photo must be a real image', async () => {
    const { col, col2, sup, id } = await scheduled();
    expect((await complete(col2, id)).status).toBe(403);
    expect((await complete(sup, id)).status).toBe(403);
    expect((await complete(col, id, { photo: Buffer.from('this is not an image at all').toString('base64') })).status).toBe(400);
    expect((await complete(col, id, { photo: undefined })).status).toBe(400);
    expect((await complete(col, id, { weightKg: -3 })).status).toBe(400);
    expect((await complete(col, id)).status).toBe(200);
    expect((await complete(col, id)).status).toBe(409);
  });

  it('computes the proof on the server: hash, bin code and distance', async () => {
    const { col, admin, id } = await scheduled();
    await complete(col, id, { binCode: 'wrong', location: { lat: -1.2833, lng: 36.8319, accuracy: 5 } });
    const c = (await admin.get('/api/state')).body.collections.find((x: any) => x.id === id);
    expect(c.evidence.binCodeScanned).toBe(false);
    expect(c.evidence.photoHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(c.evidence.distanceToBinM).toBeGreaterThan(1000);
    expect(c.review.status).toBe('Pending');
    expect((await admin.get('/api/state')).body.bins.find((b: any) => b.id === 'B001').fillLevel).toBe(0);
  });

  it('keeps a collection out of batches until a supervisor approves it', async () => {
    const { col, sup, admin, id } = await scheduled();
    await complete(col, id);
    const day = (await admin.get('/api/state')).body.collections[0].completedAt.slice(0, 10);
    expect((await sup.post('/api/batches/seal', { day })).status).toBe(409);
    await sup.post(`/api/collections/${id}/review`, { decision: 'approve' });
    const sealed = await sup.post('/api/batches/seal', { day });
    expect(sealed.status).toBe(201);
    // Sealing again finds nothing left.
    expect((await sup.post('/api/batches/seal', { day })).status).toBe(409);
  });

  it('keeps wrong-code and too-far collections out of batches even when approved', async () => {
    const { col, sup, admin, colId } = await scheduled();
    const when = new Date().toISOString();
    const second = (await sup.post('/api/collections', { binId: 'B002', collectorUserId: colId, scheduledDate: when })).body.id as string;
    const third = (await sup.post('/api/collections', { binId: 'B003', collectorUserId: colId, scheduledDate: when })).body.id as string;
    await complete(col, second, { binCode: 'B999' });
    await complete(col, third, { binCode: 'B003', location: { lat: -0.2, lng: 36.0, accuracy: 5 } });
    for (const id of [second, third]) await sup.post(`/api/collections/${id}/review`, { decision: 'approve' });
    const day = (await admin.get('/api/state')).body.collections.find((c: any) => c.id === second).completedAt.slice(0, 10);
    expect((await sup.post('/api/batches/seal', { day })).status).toBe(409);
  });

  it('seals an approved collection into a batch anyone can verify, with no names inside', async () => {
    const { col, sup, id } = await scheduled();
    await complete(col, id);
    await sup.post(`/api/collections/${id}/review`, { decision: 'approve', note: 'Photo matches' });
    const state = (await sup.get('/api/state')).body;
    const day = state.collections[0].completedAt.slice(0, 10);
    await sup.post('/api/batches/seal', { day });
    const batch: Batch = (await sup.get('/api/state')).body.batches[0];
    expect(batch.count).toBe(1);
    expect(batch.totalKg).toBe(12.5);
    expect(checkBatch(batch).rootOk).toBe(true);
    const exported = JSON.stringify(batch);
    expect(exported).not.toMatch(/Wanjiru|col@x\.test|Sam Supervisor/);
    expect((await sup.get('/api/state')).body.collections[0].batchId).toBe(batch.id);
  });

  it('sends a rejected collection back with the reason, and needs a fresh review after redoing it', async () => {
    const { col, sup, id } = await scheduled();
    await complete(col, id);
    expect((await sup.post(`/api/collections/${id}/review`, { decision: 'reject' })).status).toBe(400);
    expect((await col.post(`/api/collections/${id}/review`, { decision: 'approve' })).status).toBe(403);
    expect((await sup.post(`/api/collections/${id}/review`, { decision: 'reject', note: 'Photo is blurry' })).status).toBe(200);
    const mine = (await col.get('/api/state')).body.collections[0];
    expect(mine.status).toBe('In Progress');
    expect(mine.evidence).toBeUndefined();
    expect(mine.review).toMatchObject({ status: 'Rejected', note: 'Photo is blurry' });
    expect((await col.req('GET', `/api/collections/${id}/photo`)).status).toBe(404);
    expect((await complete(col, id)).status).toBe(200);
    expect((await col.get('/api/state')).body.collections[0].review.status).toBe('Pending');
  });

  it('shows the proof photo only to its collector and to staff', async () => {
    const { col, col2, sup, anon, base, id } = await scheduled();
    await complete(col, id);
    expect((await anon.get(`/api/collections/${id}/photo`)).status).toBe(401);
    expect((await col2.get(`/api/collections/${id}/photo`)).status).toBe(403);
    for (const who of [col, sup]) {
      const res = await fetch(`${base}/api/collections/${id}/photo`, { headers: { cookie: who.cookie } });
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('image/png');
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    }
  });

  it('refuses to delete a bin that has completed collections, and to cancel one', async () => {
    const { col, admin, sup, id } = await scheduled();
    await complete(col, id);
    expect((await admin.del('/api/bins/B001')).status).toBe(409);
    expect((await sup.del(`/api/collections/${id}`)).status).toBe(409);
    expect((await admin.del('/api/bins/B003')).status).toBe(200);
  });

  it('schedules every bin that needs collecting only once', async () => {
    const { sup, colId } = await boot();
    const first = await sup.post('/api/collections/bulk', { collectorUserId: colId, scheduledDate: new Date().toISOString() });
    expect(first.status).toBe(201);
    expect(first.body.created).toBe(2);
    expect((await sup.post('/api/collections/bulk', { collectorUserId: colId, scheduledDate: new Date().toISOString() })).status).toBe(409);
  });

  it('only assigns work to active collectors', async () => {
    const { sup, admin, col2Id, colId } = await boot();
    const when = new Date().toISOString();
    expect((await sup.post('/api/collections', { binId: 'B001', collectorUserId: 1, scheduledDate: when })).status).toBe(400);
    await admin.patch(`/api/users/${col2Id}`, { active: false });
    expect((await sup.post('/api/collections', { binId: 'B001', collectorUserId: col2Id, scheduledDate: when })).status).toBe(400);
    expect((await sup.post('/api/collections', { binId: 'B001', collectorUserId: colId, scheduledDate: when })).status).toBe(201);
  });
});

describe('public reporting', () => {
  it('lets anyone list bins without fill levels or coordinates', async () => {
    const { anon } = await boot();
    const { status, body } = await anon.get('/api/public/bins');
    expect(status).toBe(200);
    expect(body.bins).toHaveLength(4);
    expect(Object.keys(body.bins[0]).sort()).toEqual(['county', 'id', 'location', 'name']);
  });

  it('records a resident report as medium priority, and staff see it', async () => {
    const { anon, sup } = await boot();
    const r = await anon.post('/api/public/reports', { binId: 'B003', category: 'Illegal Dumping', description: 'Rubble behind the market <script>alert(1)</script>', priority: 'High', status: 'Resolved' });
    expect(r.status).toBe(201);
    const mine = (await sup.get('/api/state')).body.reports.find((x: any) => x.binId === 'B003');
    expect(mine).toMatchObject({ source: 'public', priority: 'Medium', status: 'Open', category: 'Illegal Dumping' });
  });

  it('ignores a bot that fills the hidden field, and rejects unknown bins and empty "Other"', async () => {
    const { anon, sup } = await boot();
    expect((await anon.post('/api/public/reports', { binId: 'B001', category: 'Damaged', website: 'http://spam.example' })).status).toBe(201);
    expect((await sup.get('/api/state')).body.reports).toHaveLength(0);
    expect((await anon.post('/api/public/reports', { binId: 'B999', category: 'Damaged' })).status).toBe(400);
    expect((await anon.post('/api/public/reports', { binId: 'B001', category: 'Other' })).status).toBe(400);
  });

  it('limits how many reports one address can send', async () => {
    const { anon } = await boot();
    for (let i = 0; i < 5; i++) expect((await anon.post('/api/public/reports', { binId: 'B001', category: 'Overflowing' })).status).toBe(201);
    expect((await anon.post('/api/public/reports', { binId: 'B001', category: 'Overflowing' })).status).toBe(429);
  });
});

describe('settings', () => {
  it('lets only an admin change them, and checks the registry address', async () => {
    const { admin, sup } = await boot();
    expect((await admin.patch('/api/settings', { registryAddress: 'nope' })).status).toBe(400);
    const addr = '0x' + 'ab'.repeat(20);
    expect((await admin.patch('/api/settings', { registryAddress: addr, demoMode: false })).body.settings).toEqual({ demoMode: false, registryAddress: addr });
    expect((await new Client(admin.base).get('/api/public/config')).body.registryAddress).toBe(addr);
    expect((await sup.get('/api/state')).body.settings.demoMode).toBe(false);
  });

  it('never sends the pseudonym salt to a client', async () => {
    const { admin } = await boot();
    expect(JSON.stringify((await admin.get('/api/state')).body)).not.toMatch(/salt/i);
  });
});
