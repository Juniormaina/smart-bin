import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';

export type DB = DatabaseSync;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('collector','supervisor','admin')),
  pass_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS bins (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  location TEXT NOT NULL,
  county TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('General','Plastic','Organic','Metal')),
  fill_level INTEGER NOT NULL DEFAULT 0,
  last_updated TEXT NOT NULL,
  lat REAL,
  lng REAL
);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  bin_id TEXT NOT NULL REFERENCES bins(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  priority TEXT NOT NULL,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open',
  source TEXT NOT NULL DEFAULT 'staff'
);
CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY,
  bin_id TEXT NOT NULL REFERENCES bins(id) ON DELETE RESTRICT,
  collector_user_id INTEGER REFERENCES users(id),
  collector_name TEXT NOT NULL,
  collector_id TEXT,
  scheduled_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending',
  completed_at TEXT,
  notes TEXT,
  evidence TEXT,
  review TEXT,
  batch_id TEXT
);
CREATE TABLE IF NOT EXISTS photos (
  collection_id TEXT PRIMARY KEY REFERENCES collections(id) ON DELETE CASCADE,
  mime TEXT NOT NULL,
  data BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS batches (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  root TEXT NOT NULL,
  created_at TEXT NOT NULL,
  count INTEGER NOT NULL,
  total_kg REAL NOT NULL,
  leaves TEXT NOT NULL,
  anchor TEXT
);
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

export function openDb(file: string): DB {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  return db;
}

/** Runs fn in one transaction. The database is single-process and synchronous, so this also serialises id allocation. */
export function tx<T>(db: DB, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export function kvGet(db: DB, key: string): string | undefined {
  const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value;
}

export function kvSet(db: DB, key: string, value: string): void {
  db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
}

/** Secret that keeps collector pseudonyms from being reversed. Created once and never sent to a client. */
export function getSalt(db: DB): string {
  let salt = kvGet(db, 'salt');
  if (!salt) {
    salt = randomBytes(16).toString('hex');
    kvSet(db, 'salt', salt);
  }
  return salt;
}

export interface Settings {
  demoMode: boolean;
  registryAddress?: string;
}

export function getSettings(db: DB): Settings {
  const registry = kvGet(db, 'registryAddress');
  return { demoMode: kvGet(db, 'demoMode') === '1', registryAddress: registry || undefined };
}
