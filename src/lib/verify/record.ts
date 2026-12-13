import type { AttestationRecord, Bin, Collection, Hex } from '../../types';
import { canonicalJson } from './canonical';
import { hashLeaf, keccakUtf8 } from './hash';

/** Largest distance between the collector and the bin for a collection to count, in metres. */
export const MAX_DISTANCE_M = 75;
/** Worst GPS accuracy we accept, in metres. */
export const MAX_ACCURACY_M = 100;

/**
 * Pseudonym for a collector: the same person always gets the same ID, but the ID cannot be
 * turned back into a name without the secret salt, which never leaves this device.
 */
export function makeCollectorId(name: string, salt: string): string {
  const normalised = name.trim().toLowerCase().replace(/\s+/g, ' ');
  return `col_${keccakUtf8(`${salt}:${normalised}`).slice(2, 18)}`;
}

export type Ineligible =
  | 'not-completed'
  | 'no-evidence'
  | 'no-weight'
  | 'no-bin-code'
  | 'no-photo'
  | 'no-location'
  | 'too-far'
  | 'already-batched'
  | 'not-reviewed'
  | 'rejected'
  | 'unknown-bin';

export const INELIGIBLE_TEXT: Record<Ineligible, string> = {
  'not-completed': 'Not completed yet',
  'no-evidence': 'No evidence recorded',
  'no-weight': 'Weight missing',
  'no-bin-code': 'Bin code not confirmed',
  'no-photo': 'Photo missing',
  'no-location': 'Location missing',
  'too-far': `Too far from the bin (over ${MAX_DISTANCE_M} m)`,
  'already-batched': 'Already in a batch',
  'not-reviewed': 'Waiting for supervisor review',
  rejected: 'Rejected by supervisor',
  'unknown-bin': 'Bin not found',
};

/** With requireReview, a supervisor must have approved the collection. The server always requires it. */
export function checkEligibility(c: Collection, bin: Bin | undefined, demoMode: boolean, requireReview = false): Ineligible | null {
  if (c.status !== 'Completed' || !c.completedAt) return 'not-completed';
  if (c.batchId) return 'already-batched';
  if (!bin) return 'unknown-bin';
  const e = c.evidence;
  if (!e) return 'no-evidence';
  if (!(e.weightKg > 0)) return 'no-weight';
  if (!e.binCodeScanned) return 'no-bin-code';
  if (!e.photoHash) return 'no-photo';
  if (requireReview && c.review?.status !== 'Approved') return c.review?.status === 'Rejected' ? 'rejected' : 'not-reviewed';
  if (e.lat === undefined || e.lng === undefined) return 'no-location';
  if (!demoMode) {
    if (e.distanceToBinM === undefined || e.distanceToBinM > MAX_DISTANCE_M) return 'too-far';
    if (e.accuracyM !== undefined && e.accuracyM > MAX_ACCURACY_M) return 'too-far';
  }
  return null;
}

/** Builds the exact record that gets hashed. Throws if the collection is not eligible. */
export function buildRecord(c: Collection, bin: Bin, collectorId: string): AttestationRecord {
  const e = c.evidence;
  if (!e || !c.completedAt || !e.photoHash || e.lat === undefined || e.lng === undefined) {
    throw new Error('Collection is missing evidence needed for a record');
  }
  return {
    v: 1,
    collectionId: c.id,
    binId: bin.id,
    collectorId,
    category: bin.category,
    weightGrams: Math.round(e.weightKg * 1000),
    completedAt: new Date(c.completedAt).toISOString(),
    latE3: Math.round(e.lat * 1000),
    lngE3: Math.round(e.lng * 1000),
    photoHash: e.photoHash,
  };
}

export const hashRecord = (r: AttestationRecord): Hex => keccakUtf8(canonicalJson(r));
export const leafOf = (r: AttestationRecord): Hex => hashLeaf(hashRecord(r));
