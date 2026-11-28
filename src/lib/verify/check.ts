import type { AttestationRecord, Batch, Hex } from '../../types';
import { hashLeaf, isHex32 } from './hash';
import { hashRecord } from './record';
import { verifyProof } from './merkle';

export interface LeafCheck {
  collectionId: string;
  /** Leaf recomputed from the record, not trusted from the file. */
  leaf: Hex;
  /** The record hashes to the stored leaf, and the proof leads to the batch root. */
  valid: boolean;
}

/** Checks an exported batch without trusting any hash stored in it: every leaf is recomputed from its record. */
export function checkBatch(batch: Batch): { rootOk: boolean; leaves: LeafCheck[] } {
  const leaves = batch.leaves.map((l) => {
    const leaf = hashLeaf(hashRecord(l.record));
    return { collectionId: l.collectionId, leaf, valid: leaf === l.leaf && verifyProof(batch.root, leaf, l.proof) };
  });
  return { rootOk: leaves.length > 0 && leaves.every((l) => l.valid), leaves };
}

/** Parses pasted text into a batch, or returns a readable reason it is not one. */
export function parseBatch(text: string): { batch?: Batch; error?: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: 'That is not valid JSON. Paste the whole exported batch file.' };
  }
  const b = data as Partial<Batch>;
  if (!b || !isHex32(b.root) || !Array.isArray(b.leaves) || b.leaves.length === 0) return { error: 'This does not look like an exported Smart Bin batch.' };
  for (const l of b.leaves) {
    const r = l?.record as AttestationRecord | undefined;
    if (!r || r.v !== 1 || !isHex32(l.leaf) || !Array.isArray(l.proof) || !l.proof.every(isHex32)) {
      return { error: 'A record in this batch is malformed.' };
    }
  }
  return { batch: b as Batch };
}
