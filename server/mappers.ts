import type { Batch, Bin, Collection, User, WasteReport } from '../src/types';
import { statusForFill } from '../src/lib/bins';
import type { DB } from './db';

type Row = Record<string, unknown>;

const json = <T>(v: unknown): T | undefined => (typeof v === 'string' ? (JSON.parse(v) as T) : undefined);
const opt = <T>(v: unknown): T | undefined => (v === null || v === undefined ? undefined : (v as T));

export function binFromRow(r: Row): Bin {
  const fillLevel = r.fill_level as number;
  return {
    id: r.id as string,
    name: r.name as string,
    location: r.location as string,
    county: r.county as string,
    category: r.category as Bin['category'],
    fillLevel,
    status: statusForFill(fillLevel),
    lastUpdated: r.last_updated as string,
    lat: opt<number>(r.lat),
    lng: opt<number>(r.lng),
  };
}

export function reportFromRow(r: Row): WasteReport {
  return {
    id: r.id as string,
    binId: r.bin_id as string,
    title: r.title as string,
    description: r.description as string,
    category: r.category as WasteReport['category'],
    priority: r.priority as WasteReport['priority'],
    createdAt: r.created_at as string,
    status: r.status as WasteReport['status'],
    source: r.source as WasteReport['source'],
  };
}

export function collectionFromRow(r: Row, hasPhoto: boolean): Collection {
  return {
    id: r.id as string,
    binId: r.bin_id as string,
    collectorName: r.collector_name as string,
    collectorUserId: opt<number>(r.collector_user_id),
    collectorId: opt<string>(r.collector_id),
    scheduledDate: r.scheduled_date as string,
    status: r.status as Collection['status'],
    completedAt: opt<string>(r.completed_at),
    notes: opt<string>(r.notes),
    evidence: json(r.evidence),
    review: json(r.review),
    batchId: opt<string>(r.batch_id),
    hasPhoto,
  };
}

const COLLECTION_SQL = `SELECT c.*, EXISTS(SELECT 1 FROM photos p WHERE p.collection_id = c.id) AS has_photo FROM collections c`;

export function listCollections(db: DB, onlyUserId?: number): Collection[] {
  const rows = (onlyUserId === undefined
    ? db.prepare(`${COLLECTION_SQL} ORDER BY c.id`).all()
    : db.prepare(`${COLLECTION_SQL} WHERE c.collector_user_id = ? ORDER BY c.id`).all(onlyUserId)) as Row[];
  return rows.map((r) => collectionFromRow(r, r.has_photo === 1));
}

export function getCollection(db: DB, id: string): Collection | undefined {
  const r = db.prepare(`${COLLECTION_SQL} WHERE c.id = ?`).get(id) as Row | undefined;
  return r ? collectionFromRow(r, r.has_photo === 1) : undefined;
}

export const listBins = (db: DB): Bin[] => (db.prepare('SELECT * FROM bins ORDER BY id').all() as Row[]).map(binFromRow);
export const getBin = (db: DB, id: string): Bin | undefined => {
  const r = db.prepare('SELECT * FROM bins WHERE id = ?').get(id) as Row | undefined;
  return r ? binFromRow(r) : undefined;
};

export const listReports = (db: DB): WasteReport[] =>
  (db.prepare('SELECT * FROM reports ORDER BY created_at DESC, id DESC').all() as Row[]).map(reportFromRow);

export function listBatches(db: DB): Batch[] {
  return (db.prepare('SELECT * FROM batches ORDER BY date DESC, created_at DESC').all() as Row[]).map((r) => ({
    id: r.id as string,
    date: r.date as string,
    root: r.root as Batch['root'],
    createdAt: r.created_at as string,
    count: r.count as number,
    totalKg: r.total_kg as number,
    leaves: json<Batch['leaves']>(r.leaves) ?? [],
    anchor: json<Batch['anchor']>(r.anchor),
  }));
}

export const userFromRow = (r: Row): User => ({
  id: r.id as number,
  email: r.email as string,
  name: r.name as string,
  role: r.role as User['role'],
  active: r.active === 1,
});
