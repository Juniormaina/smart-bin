import type { AppSettings, Batch, Bin, Collection, WasteReport } from '../types';

export interface BackupData {
  bins: Bin[];
  reports: WasteReport[];
  collections: Collection[];
  batches: Batch[];
  settings: AppSettings;
}

interface BackupFile extends BackupData {
  app: 'smart-bin';
  version: 1;
  exportedAt: string;
}

export function makeBackup(data: BackupData, now: Date = new Date()): string {
  const file: BackupFile = { app: 'smart-bin', version: 1, exportedAt: now.toISOString(), ...data };
  return JSON.stringify(file, null, 2);
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const hasId = (v: unknown): boolean => isObject(v) && typeof v.id === 'string' && v.id !== '';

/** Parses a backup file. Throws an Error with a message that is safe to show the user. */
export function parseBackup(text: string): BackupData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  if (!isObject(raw) || raw.app !== 'smart-bin') throw new Error('That is not a Smart Bin backup.');
  if (raw.version !== 1) throw new Error('This backup was made by a newer version of Smart Bin.');

  const lists = ['bins', 'reports', 'collections', 'batches'] as const;
  for (const key of lists) {
    const list = raw[key];
    if (!Array.isArray(list) || !list.every(hasId)) throw new Error(`The backup's ${key} are missing or damaged.`);
  }
  const ids = (raw.bins as Bin[]).map((b) => b.id);
  if (new Set(ids).size !== ids.length) throw new Error('The backup has duplicate bin ids.');
  const settings = isObject(raw.settings) && typeof raw.settings.demoMode === 'boolean' ? (raw.settings as unknown as AppSettings) : { demoMode: true };

  return {
    bins: raw.bins as Bin[],
    reports: raw.reports as WasteReport[],
    collections: raw.collections as Collection[],
    batches: raw.batches as Batch[],
    settings,
  };
}
