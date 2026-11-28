import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../src/lib/verify/canonical';
import { keccakUtf8, hashLeaf } from '../src/lib/verify/hash';
import { buildTree, getProof, verifyProof } from '../src/lib/verify/merkle';
import { buildRecord, checkEligibility, hashRecord, makeCollectorId } from '../src/lib/verify/record';
import { buildBatch, pendingDays } from '../src/lib/verify/batch';
import { distanceMeters } from '../src/lib/verify/geo';
import type { Bin, Collection, Hex } from '../src/types';

const bin: Bin = { id: 'B001', name: 'CBD North', location: 'Nairobi', county: 'Nairobi', category: 'General', fillLevel: 80, lastUpdated: '', status: 'Normal', lat: -1.2833, lng: 36.8219 };
const photo = keccakUtf8('photo') ;
const mk = (id: string, over: Partial<Collection> = {}): Collection => ({
  id, binId: 'B001', collectorName: 'John Doe', scheduledDate: '2026-11-01T00:00:00Z', status: 'Completed',
  completedAt: '2026-11-01T09:30:00.000Z',
  evidence: { weightKg: 12.5, binCodeScanned: true, photoHash: photo, lat: -1.28331, lng: 36.82191, accuracyM: 8, distanceToBinM: 5, capturedAt: '2026-11-01T09:30:00.000Z' },
  ...over,
});

describe('hashing', () => {
  it('matches the known keccak256 of "hello"', () => {
    expect(keccakUtf8('hello')).toBe('0x1c8aff950685c2ed4bc3174f3472287b56d9517b9c948127319a09a7a36deac8');
  });
  it('canonical JSON ignores key order and undefined, rejects floats', () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 1, c: undefined }] })).toBe('{"a":[2,{"d":1}],"b":1}');
    expect(() => canonicalJson({ x: 1.5 })).toThrow();
  });
});

describe('merkle', () => {
  const leaves = Array.from({ length: 7 }, (_, i) => hashLeaf(keccakUtf8(`r${i}`)));
  it('every leaf proves against the root, for sizes 1..9', () => {
    for (let n = 1; n <= 9; n++) {
      const ls = Array.from({ length: n }, (_, i) => hashLeaf(keccakUtf8(`n${n}-${i}`)));
      const t = buildTree(ls);
      for (const l of ls) expect(verifyProof(t.root, l, getProof(t, l))).toBe(true);
    }
  });
  it('root does not depend on input order', () => {
    expect(buildTree(leaves).root).toBe(buildTree([...leaves].reverse()).root);
  });
  it('rejects a wrong leaf, wrong proof and duplicates', () => {
    const t = buildTree(leaves);
    const proof = getProof(t, leaves[0]);
    expect(verifyProof(t.root, leaves[1], proof)).toBe(false);
    expect(verifyProof(t.root, leaves[0], proof.slice(1))).toBe(false);
    expect(() => buildTree([leaves[0], leaves[0]])).toThrow();
    expect(() => buildTree([])).toThrow();
  });
});

describe('records and privacy', () => {
  it('collector IDs are stable, salted and do not contain the name', () => {
    const a = makeCollectorId('John  Doe', 'salt1');
    expect(a).toBe(makeCollectorId(' john doe ', 'salt1'));
    expect(a).not.toBe(makeCollectorId('John Doe', 'salt2'));
    expect(a.toLowerCase()).not.toContain('john');
  });
  it('the record contains no name, notes or photo data, and coordinates are coarse', () => {
    const r = buildRecord(mk('C1', { notes: 'secret note' }), bin, makeCollectorId('John Doe', 's'));
    const text = JSON.stringify(r);
    expect(text).not.toMatch(/John|secret|thumb/i);
    expect(r.latE3).toBe(-1283);
    expect(r.weightGrams).toBe(12500);
  });
  it('changing any field changes the record hash', () => {
    const base = buildRecord(mk('C1'), bin, 'col_x');
    expect(hashRecord({ ...base, weightGrams: base.weightGrams + 1 })).not.toBe(hashRecord(base));
  });
});

describe('eligibility', () => {
  it('accepts good evidence and names each failure', () => {
    expect(checkEligibility(mk('C1'), bin, false)).toBeNull();
    expect(checkEligibility(mk('C1', { status: 'Pending' }), bin, false)).toBe('not-completed');
    expect(checkEligibility(mk('C1', { evidence: undefined }), bin, false)).toBe('no-evidence');
    const ev = mk('C1').evidence!;
    expect(checkEligibility(mk('C1', { evidence: { ...ev, weightKg: 0 } }), bin, false)).toBe('no-weight');
    expect(checkEligibility(mk('C1', { evidence: { ...ev, binCodeScanned: false } }), bin, false)).toBe('no-bin-code');
    expect(checkEligibility(mk('C1', { evidence: { ...ev, photoHash: undefined } }), bin, false)).toBe('no-photo');
    expect(checkEligibility(mk('C1', { evidence: { ...ev, lat: undefined } }), bin, false)).toBe('no-location');
    expect(checkEligibility(mk('C1', { evidence: { ...ev, distanceToBinM: 500 } }), bin, false)).toBe('too-far');
    expect(checkEligibility(mk('C1', { batchId: 'b' }), bin, false)).toBe('already-batched');
  });
  it('demo mode skips only the distance check', () => {
    const ev = mk('C1').evidence!;
    expect(checkEligibility(mk('C1', { evidence: { ...ev, distanceToBinM: 5000 } }), bin, true)).toBeNull();
    expect(checkEligibility(mk('C1', { evidence: { ...ev, binCodeScanned: false } }), bin, true)).toBe('no-bin-code');
  });
});

describe('batches', () => {
  const cols = [mk('C1'), mk('C2'), mk('C3', { completedAt: '2026-11-02T10:00:00.000Z' })];
  it('groups by UTC day and builds a batch whose proofs all verify', () => {
    const days = pendingDays(cols, [bin], false);
    expect(Object.keys(days).sort()).toEqual(['2026-11-01', '2026-11-02']);
    const { batch, collectionIds } = buildBatch('2026-11-01', days['2026-11-01'], [bin], 'salt', new Date('2026-11-03T00:00:00Z'));
    expect(collectionIds).toEqual(['C1', 'C2']);
    expect(batch.count).toBe(2);
    expect(batch.totalKg).toBe(25);
    for (const l of batch.leaves) expect(verifyProof(batch.root, l.leaf as Hex, l.proof)).toBe(true);
  });
  it('is deterministic and the exported batch holds no personal data', () => {
    const a = buildBatch('2026-11-01', [cols[0], cols[1]], [bin], 'salt');
    const b = buildBatch('2026-11-01', [cols[1], cols[0]], [bin], 'salt');
    expect(a.batch.root).toBe(b.batch.root);
    expect(JSON.stringify(a.batch)).not.toMatch(/John|Doe/);
  });
});

describe('geo', () => {
  it('measures roughly 111 km per degree of latitude', () => {
    expect(Math.round(distanceMeters(0, 0, 1, 0) / 1000)).toBe(111);
    expect(distanceMeters(-1.28, 36.82, -1.28, 36.82)).toBe(0);
  });
});

import { checkBatch, parseBatch } from '../src/lib/verify/check';

describe('checkBatch / parseBatch', () => {
  const { batch } = buildBatch('2026-11-01', [mk('C1'), mk('C2'), mk('C3')], [bin], 's');
  it('accepts an untouched batch, including after a JSON round trip', () => {
    expect(checkBatch(batch).rootOk).toBe(true);
    const parsed = parseBatch(JSON.stringify(batch));
    expect(parsed.error).toBeUndefined();
    expect(checkBatch(parsed.batch!).rootOk).toBe(true);
  });
  it('detects an edited weight even when the stored hashes are left alone', () => {
    const t = JSON.parse(JSON.stringify(batch));
    t.leaves[0].record.weightGrams += 1000;
    const res = checkBatch(t);
    expect(res.rootOk).toBe(false);
    expect(res.leaves.filter((l) => !l.valid)).toHaveLength(1);
  });
  it('rejects garbage input with a reason', () => {
    expect(parseBatch('nope').error).toMatch(/JSON/);
    expect(parseBatch('{}').error).toMatch(/batch/);
  });
});
