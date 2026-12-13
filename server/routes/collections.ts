import { Router } from 'express';
import type { Ctx } from '../app';
import { requireRole } from '../auth';
import { getSalt, getSettings, tx } from '../db';
import { getBin, getCollection, listBins, listCollections } from '../mappers';
import { ah, bad, HttpError, isoDate, num, oneOf, optStr, str } from '../util';
import { nextId } from '../../src/lib/bins';
import { distanceMeters } from '../../src/lib/verify/geo';
import { keccakBytes } from '../../src/lib/verify/hash';
import { makeCollectorId } from '../../src/lib/verify/record';
import { buildBatch, pendingDays } from '../../src/lib/verify/batch';
import { isHex32 } from '../../src/lib/verify/hash';
import type { CollectionEvidence, Review } from '../../src/types';

export const MAX_PHOTO_BYTES = 6 * 1024 * 1024;
const FUJI_CHAIN_ID = 43113;

/** Identifies the image from its first bytes. The declared type from the client is never trusted. */
export function sniffImage(b: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 12 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

export function collectionRoutes({ db }: Ctx): Router {
  const r = Router();
  const staff = requireRole('supervisor', 'admin');

  const activeCollector = (id: unknown) => {
    const userId = num(id, 'Collector', 1, Number.MAX_SAFE_INTEGER);
    const row = db.prepare("SELECT id, name FROM users WHERE id = ? AND role = 'collector' AND active = 1").get(userId) as { id: number; name: string } | undefined;
    if (!row) throw bad('Choose an active collector.');
    return row;
  };

  // ---- Scheduling ----

  r.post('/collections', staff, ah((req, res) => {
    const binId = str(req.body?.binId, 'Bin', 20);
    if (!getBin(db, binId)) throw bad('Choose a bin that exists.');
    const collector = activeCollector(req.body?.collectorUserId);
    const scheduledDate = isoDate(req.body?.scheduledDate, 'Date');
    const id = tx(db, () => {
      const newId = nextId('C', listCollections(db).map((c) => c.id));
      db.prepare('INSERT INTO collections (id, bin_id, collector_user_id, collector_name, scheduled_date, status) VALUES (?,?,?,?,?,?)')
        .run(newId, binId, collector.id, collector.name, scheduledDate, 'Pending');
      return newId;
    });
    res.status(201).json({ id });
  }));

  /** One task for every bin that needs collecting and has none open. */
  r.post('/collections/bulk', staff, ah((req, res) => {
    const collector = activeCollector(req.body?.collectorUserId);
    const scheduledDate = isoDate(req.body?.scheduledDate, 'Date');
    const created = tx(db, () => {
      const all = listCollections(db);
      const ids = all.map((c) => c.id);
      const due = listBins(db).filter((b) => b.status !== 'Normal' && !all.some((c) => c.binId === b.id && c.status !== 'Completed'));
      const insert = db.prepare('INSERT INTO collections (id, bin_id, collector_user_id, collector_name, scheduled_date, status) VALUES (?,?,?,?,?,?)');
      for (const b of due) {
        const id = nextId('C', ids);
        ids.push(id);
        insert.run(id, b.id, collector.id, collector.name, scheduledDate, 'Pending');
      }
      return due.length;
    });
    if (created === 0) throw new HttpError(409, 'Every bin that needs collecting already has a task.');
    res.status(201).json({ created });
  }));

  r.delete('/collections/:id', staff, ah((req, res) => {
    const c = getCollection(db, req.params.id);
    if (!c) throw new HttpError(404, 'No such collection.');
    if (c.status === 'Completed') throw new HttpError(409, 'A completed collection is kept for the records.');
    db.prepare('DELETE FROM collections WHERE id = ?').run(c.id);
    res.json({ ok: true });
  }));

  r.post('/collections/:id/start', requireRole(), ah((req, res) => {
    const c = getCollection(db, req.params.id);
    if (!c) throw new HttpError(404, 'No such collection.');
    const isStaff = req.user!.role !== 'collector';
    if (!isStaff && c.collectorUserId !== req.user!.id) throw new HttpError(403, 'This task is assigned to someone else.');
    if (c.status !== 'Pending') throw new HttpError(409, 'Only a pending task can be started.');
    db.prepare("UPDATE collections SET status = 'In Progress' WHERE id = ?").run(c.id);
    res.json({ ok: true });
  }));

  // ---- Evidence ----

  /**
   * The assigned collector submits proof. The server, not the browser, hashes the photo, checks the bin code and
   * measures the distance, so none of those can be claimed without being true.
   */
  r.post('/collections/:id/complete', requireRole('collector'), ah((req, res) => {
    const c = getCollection(db, req.params.id);
    if (!c) throw new HttpError(404, 'No such collection.');
    if (c.collectorUserId !== req.user!.id) throw new HttpError(403, 'This task is assigned to someone else.');
    if (c.status === 'Completed') throw new HttpError(409, 'This collection is already completed.');
    const bin = getBin(db, c.binId);
    if (!bin) throw new HttpError(404, 'The bin for this task no longer exists.');

    const weightKg = num(req.body?.weightKg, 'Weight', 0.1, 5000);
    const code = str(req.body?.binCode, 'Bin code', 30);
    const encoded = typeof req.body?.photo === 'string' ? req.body.photo : '';
    if (!encoded) throw bad('A photo of the scale or load is required.');
    if (encoded.length > MAX_PHOTO_BYTES * 1.4) throw new HttpError(413, 'That photo is too large.');
    const bytes = Buffer.from(encoded, 'base64');
    if (bytes.length === 0 || bytes.length > MAX_PHOTO_BYTES) throw new HttpError(413, 'That photo is too large.');
    const mime = sniffImage(bytes);
    if (!mime) throw bad('The photo must be a JPEG, PNG or WebP image.');

    let lat: number | undefined;
    let lng: number | undefined;
    let accuracyM: number | undefined;
    const loc = req.body?.location;
    if (loc && typeof loc === 'object') {
      lat = num(loc.lat, 'Latitude', -90, 90);
      lng = num(loc.lng, 'Longitude', -180, 180);
      accuracyM = loc.accuracy === undefined ? undefined : num(loc.accuracy, 'Accuracy', 0, 1_000_000);
    }
    const settings = getSettings(db);
    const hasBinCoords = bin.lat !== undefined && bin.lng !== undefined;
    const distanceToBinM = lat !== undefined && lng !== undefined && hasBinCoords ? Math.round(distanceMeters(lat, lng, bin.lat!, bin.lng!)) : undefined;
    // Demo mode only: sample bins have made-up coordinates, so fall back to the bin's own position.
    if (lat === undefined && settings.demoMode && hasBinCoords) {
      lat = bin.lat;
      lng = bin.lng;
    }

    const now = new Date().toISOString();
    const evidence: CollectionEvidence = {
      weightKg,
      binCodeScanned: code.toUpperCase() === bin.id.toUpperCase(),
      photoHash: keccakBytes(new Uint8Array(bytes)),
      lat, lng, accuracyM, distanceToBinM,
      capturedAt: now,
    };
    const review: Review = { status: 'Pending' };
    tx(db, () => {
      db.prepare("UPDATE collections SET status='Completed', completed_at=?, collector_id=?, evidence=?, review=? WHERE id=?")
        .run(now, makeCollectorId(c.collectorName, getSalt(db)), JSON.stringify(evidence), JSON.stringify(review), c.id);
      db.prepare('INSERT INTO photos (collection_id, mime, data) VALUES (?,?,?) ON CONFLICT(collection_id) DO UPDATE SET mime = excluded.mime, data = excluded.data')
        .run(c.id, mime, bytes);
      // The bin has just been emptied.
      db.prepare('UPDATE bins SET fill_level = 0, last_updated = ? WHERE id = ?').run(now, bin.id);
    });
    res.json({ ok: true });
  }));

  /** The proof photo. Visible to the collector who took it and to staff, never public. */
  r.get('/collections/:id/photo', requireRole(), (req, res) => {
    const c = getCollection(db, req.params.id);
    if (!c) throw new HttpError(404, 'No such collection.');
    if (req.user!.role === 'collector' && c.collectorUserId !== req.user!.id) throw new HttpError(403, 'Not your task.');
    const row = db.prepare('SELECT mime, data FROM photos WHERE collection_id = ?').get(c.id) as { mime: string; data: Uint8Array } | undefined;
    if (!row) throw new HttpError(404, 'No photo.');
    res.setHeader('Content-Type', row.mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(Buffer.from(row.data));
  });

  /**
   * Supervisor decision. Approval makes the collection eligible for a batch. Rejection sends it back to the collector
   * to redo. Nobody reviews their own work.
   */
  r.post('/collections/:id/review', staff, ah((req, res) => {
    const c = getCollection(db, req.params.id);
    if (!c) throw new HttpError(404, 'No such collection.');
    if (c.status !== 'Completed') throw new HttpError(409, 'Only a completed collection can be reviewed.');
    if (c.batchId) throw new HttpError(409, 'This collection is already sealed in a batch.');
    if (c.collectorUserId === req.user!.id) throw new HttpError(403, 'You cannot review your own collection.');
    const decision = oneOf(req.body?.decision, 'Decision', ['approve', 'reject'] as const);
    const note = optStr(req.body?.note, 'Note', 500);
    const at = new Date().toISOString();

    if (decision === 'approve') {
      const review: Review = { status: 'Approved', by: req.user!.name, at, note: note || undefined };
      db.prepare('UPDATE collections SET review = ? WHERE id = ?').run(JSON.stringify(review), c.id);
    } else {
      if (note.length < 3) throw bad('Say why it is rejected so the collector can fix it.');
      const review: Review = { status: 'Rejected', by: req.user!.name, at, note };
      tx(db, () => {
        db.prepare("UPDATE collections SET status='In Progress', completed_at=NULL, evidence=NULL, review=? WHERE id=?").run(JSON.stringify(review), c.id);
        db.prepare('DELETE FROM photos WHERE collection_id = ?').run(c.id);
      });
    }
    res.json({ ok: true });
  }));

  // ---- Batches ----

  r.post('/batches/seal', staff, ah((req, res) => {
    const day = str(req.body?.day, 'Day', 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw bad('Day must look like 2026-12-13.');
    const settings = getSettings(db);
    const bins = listBins(db);
    const list = pendingDays(listCollections(db), bins, settings.demoMode, true)[day];
    if (!list || list.length === 0) throw new HttpError(409, 'Nothing approved and ready for that day.');
    const { batch, collectionIds } = buildBatch(day, list, bins, getSalt(db));
    tx(db, () => {
      db.prepare('INSERT INTO batches (id, date, root, created_at, count, total_kg, leaves) VALUES (?,?,?,?,?,?,?)')
        .run(batch.id, batch.date, batch.root, batch.createdAt, batch.count, batch.totalKg, JSON.stringify(batch.leaves));
      const mark = db.prepare('UPDATE collections SET batch_id = ? WHERE id = ?');
      for (const id of collectionIds) mark.run(batch.id, id);
    });
    res.status(201).json({ id: batch.id });
  }));

  /** The wallet signs and sends the transaction in the browser; the server only records which transaction it was. */
  r.post('/batches/:id/anchor', staff, ah((req, res) => {
    const row = db.prepare('SELECT anchor FROM batches WHERE id = ?').get(req.params.id) as { anchor: string | null } | undefined;
    if (!row) throw new HttpError(404, 'No such batch.');
    if (row.anchor) throw new HttpError(409, 'This batch is already anchored.');
    const txHash = req.body?.txHash;
    const registry = req.body?.registry;
    if (!isHex32(txHash)) throw bad('That is not a transaction hash.');
    if (typeof registry !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(registry)) throw bad('That is not a registry address.');
    const anchor = { txHash, registry, chainId: FUJI_CHAIN_ID, anchoredAt: new Date().toISOString() };
    db.prepare('UPDATE batches SET anchor = ? WHERE id = ?').run(JSON.stringify(anchor), req.params.id);
    res.json({ ok: true });
  }));

  return r;
}
