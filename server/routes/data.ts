import { Router } from 'express';
import type { Ctx } from '../app';
import { requireRole } from '../auth';
import { getSettings, kvSet, tx } from '../db';
import { getBin, listBatches, listBins, listCollections, listReports } from '../mappers';
import { ah, bad, HttpError, num, oneOf, optStr, str } from '../util';
import { clampFill, nextId, simulateSensorReadings } from '../../src/lib/bins';
import type { WasteReport } from '../../src/types';

const CATEGORIES = ['General', 'Plastic', 'Organic', 'Metal'] as const;
const REPORT_CATEGORIES = ['Overflowing', 'Illegal Dumping', 'Damaged', 'Other'] as const;
const PRIORITIES = ['Low', 'Medium', 'High'] as const;
const REPORT_STATUSES = ['Open', 'In Progress', 'Resolved'] as const;

function readBin(body: Record<string, unknown> | undefined) {
  const hasLat = body?.lat !== undefined && body.lat !== null && body.lat !== '';
  const hasLng = body?.lng !== undefined && body.lng !== null && body.lng !== '';
  if (hasLat !== hasLng) throw bad('Enter both latitude and longitude, or leave both empty.');
  return {
    name: str(body?.name, 'Name', 100),
    location: str(body?.location, 'Location', 100),
    county: str(body?.county, 'County', 60),
    category: oneOf(body?.category, 'Category', CATEGORIES),
    fillLevel: clampFill(num(body?.fillLevel, 'Fill level', 0, 100)),
    lat: hasLat ? num(body?.lat, 'Latitude', -90, 90) : null,
    lng: hasLng ? num(body?.lng, 'Longitude', -180, 180) : null,
  };
}

export function dataRoutes({ db }: Ctx): Router {
  const r = Router();

  /** One call returns everything the signed-in role may see. Collectors get only their own tasks. */
  r.get('/state', requireRole(), (req, res) => {
    const role = req.user!.role;
    const staff = role !== 'collector';
    res.json({
      bins: listBins(db),
      reports: staff ? listReports(db) : [],
      collections: listCollections(db, staff ? undefined : req.user!.id),
      batches: staff ? listBatches(db) : [],
      settings: getSettings(db),
    });
  });

  // ---- Settings ----

  r.patch('/settings', requireRole('admin'), ah((req, res) => {
    if (req.body?.demoMode !== undefined) kvSet(db, 'demoMode', req.body.demoMode === true ? '1' : '0');
    if (req.body?.registryAddress !== undefined) {
      const v = typeof req.body.registryAddress === 'string' ? req.body.registryAddress.trim() : '';
      if (v && !/^0x[0-9a-fA-F]{40}$/.test(v)) throw bad('That is not a valid address.');
      kvSet(db, 'registryAddress', v);
    }
    res.json({ settings: getSettings(db) });
  }));

  // ---- Bins ----

  r.post('/bins', requireRole('admin'), ah((req, res) => {
    const b = readBin(req.body);
    const bin = tx(db, () => {
      const id = nextId('B', listBins(db).map((x) => x.id));
      db.prepare('INSERT INTO bins (id, name, location, county, category, fill_level, last_updated, lat, lng) VALUES (?,?,?,?,?,?,?,?,?)')
        .run(id, b.name, b.location, b.county, b.category, b.fillLevel, new Date().toISOString(), b.lat, b.lng);
      return getBin(db, id)!;
    });
    res.status(201).json({ bin });
  }));

  r.patch('/bins/:id', requireRole('admin'), ah((req, res) => {
    if (!getBin(db, req.params.id)) throw new HttpError(404, 'No such bin.');
    const b = readBin(req.body);
    db.prepare('UPDATE bins SET name=?, location=?, county=?, category=?, fill_level=?, last_updated=?, lat=?, lng=? WHERE id=?')
      .run(b.name, b.location, b.county, b.category, b.fillLevel, new Date().toISOString(), b.lat, b.lng, req.params.id);
    res.json({ bin: getBin(db, req.params.id) });
  }));

  /** Used for "emptied" and "overflow". Staff only, since it changes what everyone sees. */
  r.post('/bins/:id/fill', requireRole('supervisor', 'admin'), ah((req, res) => {
    if (!getBin(db, req.params.id)) throw new HttpError(404, 'No such bin.');
    const fill = clampFill(num(req.body?.fillLevel, 'Fill level', 0, 100));
    db.prepare('UPDATE bins SET fill_level = ?, last_updated = ? WHERE id = ?').run(fill, new Date().toISOString(), req.params.id);
    res.json({ bin: getBin(db, req.params.id) });
  }));

  r.delete('/bins/:id', requireRole('admin'), ah((req, res) => {
    const id = req.params.id;
    if (!getBin(db, id)) throw new HttpError(404, 'No such bin.');
    if (db.prepare("SELECT 1 FROM collections WHERE bin_id = ? AND status = 'Completed'").get(id)) {
      throw new HttpError(409, `${id} has completed collections, so it is kept for the records. Edit it instead.`);
    }
    tx(db, () => {
      db.prepare('DELETE FROM collections WHERE bin_id = ?').run(id);
      db.prepare('DELETE FROM reports WHERE bin_id = ?').run(id);
      db.prepare('DELETE FROM bins WHERE id = ?').run(id);
    });
    res.json({ ok: true });
  }));

  /** Demo of sensor input: advances every bin and raises a report for each new overflow. */
  r.post('/bins/simulate', requireRole('supervisor', 'admin'), (_req, res) => {
    tx(db, () => {
      const result = simulateSensorReadings(listBins(db), listReports(db));
      const update = db.prepare('UPDATE bins SET fill_level = ?, last_updated = ? WHERE id = ?');
      for (const b of result.bins) update.run(b.fillLevel, b.lastUpdated, b.id);
      const insert = db.prepare('INSERT INTO reports (id, bin_id, title, description, category, priority, created_at, status, source) VALUES (?,?,?,?,?,?,?,?,?)');
      for (const n of result.newReports) insert.run(n.id, n.binId, n.title, n.description, n.category, n.priority, n.createdAt, n.status, 'sensor');
    });
    res.json({ ok: true });
  });

  // ---- Reports ----

  r.post('/reports', requireRole(), ah((req, res) => {
    const binId = str(req.body?.binId, 'Bin', 20);
    if (!getBin(db, binId)) throw bad('Choose a bin that exists.');
    const report: Omit<WasteReport, 'id' | 'source'> = {
      binId,
      title: str(req.body?.title, 'Title', 120),
      description: optStr(req.body?.description, 'Description', 1000),
      category: oneOf(req.body?.category, 'Type', REPORT_CATEGORIES),
      priority: oneOf(req.body?.priority, 'Priority', PRIORITIES),
      createdAt: new Date().toISOString(),
      status: 'Open',
    };
    const id = tx(db, () => {
      const newId = nextId('R', listReports(db).map((x) => x.id));
      db.prepare('INSERT INTO reports (id, bin_id, title, description, category, priority, created_at, status, source) VALUES (?,?,?,?,?,?,?,?,?)')
        .run(newId, report.binId, report.title, report.description, report.category, report.priority, report.createdAt, report.status, 'staff');
      return newId;
    });
    res.status(201).json({ id });
  }));

  r.patch('/reports/:id', requireRole('supervisor', 'admin'), ah((req, res) => {
    const status = oneOf(req.body?.status, 'Status', REPORT_STATUSES);
    const result = db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(status, req.params.id);
    if (result.changes === 0) throw new HttpError(404, 'No such report.');
    res.json({ ok: true });
  }));

  r.delete('/reports/:id', requireRole('admin'), ah((req, res) => {
    const result = db.prepare('DELETE FROM reports WHERE id = ?').run(req.params.id);
    if (result.changes === 0) throw new HttpError(404, 'No such report.');
    res.json({ ok: true });
  }));

  return r;
}
