import type { Hex } from '../../types';
import { keccakPair } from './hash';

/**
 * Merkle tree that matches the AttestationRegistry contract's verifyProof():
 * each pair is hashed in sorted order, so a proof is just the list of sibling hashes.
 * Leaves are sorted first, which makes the root independent of the order records were added.
 * An odd node at the end of a level is carried up unchanged.
 */
export const hashPair = (a: Hex, b: Hex): Hex => (a < b ? keccakPair(a, b) : keccakPair(b, a));

export interface MerkleTree {
  root: Hex;
  /** layers[0] is the sorted leaves, the last layer is [root]. */
  layers: Hex[][];
}

export function buildTree(leaves: Hex[]): MerkleTree {
  if (leaves.length === 0) throw new Error('Cannot build a Merkle tree with no leaves');
  const sorted = [...leaves].map((l) => l.toLowerCase() as Hex).sort();
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === sorted[i - 1]) throw new Error('Duplicate leaf: the same record was added twice');
  }
  const layers: Hex[][] = [sorted];
  while (layers[layers.length - 1].length > 1) {
    const prev = layers[layers.length - 1];
    const next: Hex[] = [];
    for (let i = 0; i < prev.length; i += 2) {
      next.push(i + 1 < prev.length ? hashPair(prev[i], prev[i + 1]) : prev[i]);
    }
    layers.push(next);
  }
  return { root: layers[layers.length - 1][0], layers };
}

export function getProof(tree: MerkleTree, leaf: Hex): Hex[] {
  let index = tree.layers[0].indexOf(leaf.toLowerCase() as Hex);
  if (index === -1) throw new Error('Leaf is not in this tree');
  const proof: Hex[] = [];
  for (let level = 0; level < tree.layers.length - 1; level++) {
    const layer = tree.layers[level];
    const sibling = index % 2 === 0 ? index + 1 : index - 1;
    if (sibling < layer.length) proof.push(layer[sibling]);
    index = Math.floor(index / 2);
  }
  return proof;
}

export function verifyProof(root: Hex, leaf: Hex, proof: Hex[]): boolean {
  let computed = leaf.toLowerCase() as Hex;
  for (const p of proof) computed = hashPair(computed, p.toLowerCase() as Hex);
  return computed === root.toLowerCase();
}
