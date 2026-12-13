import { Router } from 'express';
import type { Ctx } from '../app';
import { getSettings, tx } from '../db';
import { getBin, listBins, listReports } from '../mappers';
import { ah, bad, HttpError, oneOf, optStr } from '../util';
import { nextId } from '../../src/lib/bins';

const CATEGORIES = ['Overflowing', 'Illegal Dumping', 'Damaged', 'Other'] as const;
/** Most open public reports one bin keeps at a time, so a flood on one bin cannot bury the rest. */
const MAX_OPEN_PUBLIC_PER_BIN = 20;

/** Endpoints anyone can use without an account. They expose no fill levels, coordinates, names or staff data. */
export function publicRoutes({ db, publicReportLimiter }: Ctx): Router {
  const r = Router();

  r.get('/public/config', (_req, res) => {
    res.json({ registryAddress: getSettings(db).registryAddress });
  });

  r.get('/public/bins', (_req, res) => {
    res.json({ bins: listBins(db).map((b) => ({ id: b.id, name: b.name, location: b.location, county: b.county })) });
  });

  r.post('/public/reports', ah((req, res) => {
    // Hidden field a person never fills in. A bot that does gets a success reply and nothing is saved.
    if (typeof req.body?.website === 'string' && req.body.website !== '') return res.status(201).json({ ok: true });

    if (!publicReportLimiter.take(req.ip ?? 'unknown')) throw new HttpError(429, 'You have sent several reports already. Please try again later.');
    const binId = typeof req.body?.binId === 'string' ? req.body.binId : '';
    const bin = getBin(db, binId);
    if (!bin) throw bad('Choose a bin from the list.');
    const category = oneOf(req.body?.category, 'Type', CATEGORIES);
    const description = optStr(req.body?.description, 'Description', 500);
    if (category === 'Other' && description.length < 5) throw bad('Please describe the problem.');

    tx(db, () => {
      const all = listReports(db);
      const openPublic = all.filter((x) => x.binId === binId && x.source === 'public' && x.status !== 'Resolved').length;
      if (openPublic >= MAX_OPEN_PUBLIC_PER_BIN) throw new HttpError(429, 'This bin already has many open reports. Staff are looking at them.');
      db.prepare('INSERT INTO reports (id, bin_id, title, description, category, priority, created_at, status, source) VALUES (?,?,?,?,?,?,?,?,?)')
        .run(nextId('R', all.map((x) => x.id)), binId, `${category} (resident report)`, description, category, 'Medium', new Date().toISOString(), 'Open', 'public');
    });
    res.status(201).json({ ok: true });
  }));

  return r;
}
