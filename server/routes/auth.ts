import { Router } from 'express';
import type { Ctx } from '../app';
import {
  clearCookieHeader, cookieHeader, createSession, destroySession, destroyUserSessions, dummyHash, hashPassword, passwordProblem,
  requireRole, sessionToken, verifyPassword,
} from '../auth';
import { kvSet, tx } from '../db';
import { listBins, userFromRow } from '../mappers';
import { ah, bad, HttpError, isEmail, oneOf, str } from '../util';
import { initialBins } from '../../src/data/mockData';
import type { Role } from '../../src/types';

const ROLES: readonly Role[] = ['collector', 'supervisor', 'admin'];

export function authRoutes({ db, secureCookies, loginLimiter, ipLoginLimiter }: Ctx): Router {
  const r = Router();

  const userCount = () => (db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n;

  const startSession = (res: import('express').Response, userId: number) => {
    const { token, maxAgeSeconds } = createSession(db, userId);
    res.setHeader('Set-Cookie', cookieHeader(token, maxAgeSeconds, secureCookies));
  };

  /** Tells the sign-in page whether this server still needs its first administrator. */
  r.get('/auth/status', (_req, res) => {
    res.json({ needsSetup: userCount() === 0 });
  });

  /** First run only: creates the administrator. Closed as soon as any user exists. */
  r.post('/auth/setup', ah(async (req, res) => {
    const email = str(req.body?.email, 'Email', 254).toLowerCase();
    if (!isEmail(email)) throw bad('Enter a valid email address.');
    const name = str(req.body?.name, 'Name', 100);
    const problem = passwordProblem(req.body?.password);
    if (problem) throw bad(problem);
    const passHash = await hashPassword(req.body.password as string);
    const loadSample = req.body?.loadSampleData === true;

    const id = tx(db, () => {
      if (userCount() > 0) throw new HttpError(409, 'This server is already set up. Sign in instead.');
      const inserted = db
        .prepare("INSERT INTO users (email, name, role, pass_hash, active, created_at) VALUES (?, ?, 'admin', ?, 1, ?)")
        .run(email, name, passHash, new Date().toISOString());
      if (loadSample) {
        const insertBin = db.prepare('INSERT INTO bins (id, name, location, county, category, fill_level, last_updated, lat, lng) VALUES (?,?,?,?,?,?,?,?,?)');
        if (listBins(db).length === 0) {
          const now = new Date().toISOString();
          for (const b of initialBins) insertBin.run(b.id, b.name, b.location, b.county, b.category, b.fillLevel, now, b.lat ?? null, b.lng ?? null);
        }
        kvSet(db, 'demoMode', '1');
      }
      return Number(inserted.lastInsertRowid);
    });
    startSession(res, id);
    res.status(201).json({ ok: true });
  }));

  r.post('/auth/login', ah(async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const key = `${req.ip}|${email}`;
    if (loginLimiter.blocked(key) || ipLoginLimiter.blocked(req.ip ?? '')) throw new HttpError(429, 'Too many failed attempts. Try again in a few minutes.');

    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as Record<string, unknown> | undefined;
    const ok = await verifyPassword(password, row ? (row.pass_hash as string) : await dummyHash());
    if (!row || !ok || row.active !== 1) {
      loginLimiter.take(key);
      ipLoginLimiter.take(req.ip ?? '');
      throw new HttpError(401, 'Email or password is not right.');
    }
    loginLimiter.reset(key);
    startSession(res, row.id as number);
    res.json({ user: userFromRow(row) });
  }));

  r.post('/auth/logout', (req, res) => {
    const token = sessionToken(req.headers.cookie);
    if (token) destroySession(db, token);
    res.setHeader('Set-Cookie', clearCookieHeader(secureCookies));
    res.json({ ok: true });
  });

  r.get('/auth/me', requireRole(), (req, res) => {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as Record<string, unknown>;
    res.json({ user: userFromRow(row) });
  });

  r.post('/auth/password', requireRole(), ah(async (req, res) => {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as Record<string, unknown>;
    if (!(await verifyPassword(String(req.body?.current ?? ''), row.pass_hash as string))) throw new HttpError(403, 'Your current password is not right.');
    const problem = passwordProblem(req.body?.next);
    if (problem) throw bad(problem);
    db.prepare('UPDATE users SET pass_hash = ? WHERE id = ?').run(await hashPassword(req.body.next as string), req.user!.id);
    // Other devices must sign in again; this one gets a fresh session.
    destroyUserSessions(db, req.user!.id);
    startSession(res, req.user!.id);
    res.json({ ok: true });
  }));

  // ---- User management (admin) ----

  r.get('/users', requireRole('admin'), (_req, res) => {
    res.json({ users: (db.prepare('SELECT * FROM users ORDER BY name').all() as Record<string, unknown>[]).map(userFromRow) });
  });

  /** Active collectors, for the scheduling form. Supervisors need this but not the full user list. */
  r.get('/users/collectors', requireRole('supervisor', 'admin'), (_req, res) => {
    const rows = db.prepare("SELECT id, name FROM users WHERE role = 'collector' AND active = 1 ORDER BY name").all();
    res.json({ collectors: rows });
  });

  r.post('/users', requireRole('admin'), ah(async (req, res) => {
    const email = str(req.body?.email, 'Email', 254).toLowerCase();
    if (!isEmail(email)) throw bad('Enter a valid email address.');
    const name = str(req.body?.name, 'Name', 100);
    const role = oneOf(req.body?.role, 'Role', ROLES);
    const problem = passwordProblem(req.body?.password);
    if (problem) throw bad(problem);
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new HttpError(409, 'Someone already uses that email.');
    const passHash = await hashPassword(req.body.password as string);
    const result = db
      .prepare('INSERT INTO users (email, name, role, pass_hash, active, created_at) VALUES (?, ?, ?, ?, 1, ?)')
      .run(email, name, role, passHash, new Date().toISOString());
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(result.lastInsertRowid)) as Record<string, unknown>;
    res.status(201).json({ user: userFromRow(row) });
  }));

  r.patch('/users/:id', requireRole('admin'), ah(async (req, res) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!row) throw new HttpError(404, 'No such user.');
    const name = req.body?.name === undefined ? (row.name as string) : str(req.body.name, 'Name', 100);
    const role = req.body?.role === undefined ? (row.role as Role) : oneOf(req.body.role, 'Role', ROLES);
    const active = req.body?.active === undefined ? row.active === 1 : req.body.active === true;

    const losesAdmin = row.role === 'admin' && row.active === 1 && (role !== 'admin' || !active);
    if (id === req.user!.id && (role !== row.role || !active)) throw bad('You cannot change your own role or deactivate yourself.');
    if (losesAdmin) {
      const admins = (db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1").get() as { n: number }).n;
      if (admins <= 1) throw bad('There must be at least one active administrator.');
    }
    let passHash = row.pass_hash as string;
    if (req.body?.password !== undefined) {
      const problem = passwordProblem(req.body.password);
      if (problem) throw bad(problem);
      passHash = await hashPassword(req.body.password as string);
    }
    db.prepare('UPDATE users SET name = ?, role = ?, active = ?, pass_hash = ? WHERE id = ?').run(name, role, active ? 1 : 0, passHash, id);
    // A changed role, password or deactivation takes effect immediately.
    if (role !== row.role || !active || req.body?.password !== undefined) destroyUserSessions(db, id);
    res.json({ user: userFromRow(db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>) });
  }));

  return r;
}
