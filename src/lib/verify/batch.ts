import type { Batch, Bin, Collection } from '../../types';
import { buildTree, getProof } from './merkle';
import { buildRecord, checkEligibility, hashRecord, makeCollectorId } from './record';
import { hashLeaf } from './hash';

/** UTC calendar day of an ISO timestamp, as YYYY-MM-DD. */
export const utcDay = (iso: string): string => new Date(iso).toISOString().slice(0, 10);

/** Days that have eligible, unbatched collections. Today is included so a batch can be previewed. */
export function pendingDays(collections: Collection[], bins: Bin[], demoMode: boolean, requireReview = false): Record<string, Collection[]> {
  const out: Record<string, Collection[]> = {};
  for (const c of collections) {
    const bin = bins.find((b) => b.id === c.binId);
    if (checkEligibility(c, bin, demoMode, requireReview) === null && c.completedAt) {
      (out[utcDay(c.completedAt)] ||= []).push(c);
    }
  }
  return out;
}

export interface BatchResult {
  batch: Batch;
  collectionIds: string[];
}

/**
 * Builds one batch from the given eligible collections (all from the same UTC day).
 * Returns the batch plus the ids to mark as batched. Does not change the inputs.
 */
export function buildBatch(date: string, collections: Collection[], bins: Bin[], salt: string, now = new Date()): BatchResult {
  if (collections.length === 0) throw new Error('No collections to batch');
  const entries = collections.map((c) => {
    const bin = bins.find((b) => b.id === c.binId);
    if (!bin) throw new Error(`Bin ${c.binId} not found`);
    const collectorId = c.collectorId ?? makeCollectorId(c.collectorName, salt);
    const record = buildRecord(c, bin, collectorId);
    const recordHash = hashRecord(record);
    return { collectionId: c.id, record, recordHash, leaf: hashLeaf(recordHash) };
  });
  const tree = buildTree(entries.map((e) => e.leaf));
  const leaves = entries
    .map((e) => ({ ...e, proof: getProof(tree, e.leaf) }))
    .sort((a, b) => a.collectionId.localeCompare(b.collectionId));
  return {
    batch: {
      id: `batch-${date}-${tree.root.slice(2, 10)}`,
      date,
      root: tree.root,
      createdAt: now.toISOString(),
      count: leaves.length,
      totalKg: leaves.reduce((s, l) => s + l.record.weightGrams, 0) / 1000,
      leaves,
    },
    collectionIds: leaves.map((l) => l.collectionId),
  };
}
