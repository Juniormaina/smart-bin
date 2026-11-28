import { keccak_256 } from '@noble/hashes/sha3.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import type { Hex } from '../../types';

export const strip0x = (h: string): string => (h.startsWith('0x') ? h.slice(2) : h);

export const keccakBytes = (b: Uint8Array): Hex => `0x${bytesToHex(keccak_256(b))}`;
export const keccakUtf8 = (s: string): Hex => keccakBytes(utf8ToBytes(s));

/** Hash of two 32-byte values joined together. Used for Merkle tree nodes. */
export const keccakPair = (a: Hex, b: Hex): Hex => keccakBytes(hexToBytes(strip0x(a) + strip0x(b)));

/** The Merkle leaf is the hash of the record hash. Hashing twice stops an inner node from being passed off as a leaf. */
export const hashLeaf = (recordHash: Hex): Hex => keccakBytes(hexToBytes(strip0x(recordHash)));

export const isHex32 = (v: unknown): v is Hex => typeof v === 'string' && /^0x[0-9a-f]{64}$/.test(v);
