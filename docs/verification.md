# Verification design

## Goal

Let a community, a funder or a regulator check that a collection was recorded and has not been edited since, without publishing anyone's personal data.

## Flow

1. **Collect.** The assigned collector completes a task and records: weight (kg), the bin code, a photo, and the device location. The server hashes the photo it receives, compares the bin code and measures the distance itself.
2. **Review.** A supervisor looks at the photo and the numbers, then approves the collection or sends it back with a reason. Nobody reviews their own work. A sent-back collection returns to the collector, and the old evidence is discarded.
3. **Check.** A collection is eligible only if it is approved, all evidence is present, the bin code matches, and the device is within 75 m of the bin (GPS accuracy at most 100 m). Demo mode skips the distance check because the sample bins use made-up coordinates.
4. **Record.** Eligible collections become an attestation record (see below).
5. **Hash.** `recordHash = keccak256(canonicalJson(record))`, and the Merkle leaf is `keccak256(recordHash)`.
6. **Seal.** All eligible collections completed on the same UTC day form one batch. The leaves are sorted and combined into a Merkle tree. The root is the batch fingerprint.
7. **Export.** The batch JSON (records, leaves, proofs, root) can be shared. Anyone can recompute a leaf from a record and check its proof against the root.

## The record

```json
{
  "v": 1,
  "collectionId": "C001",
  "binId": "B001",
  "collectorId": "col_3f9a…",
  "category": "General",
  "weightGrams": 12500,
  "completedAt": "2026-11-01T09:30:00.000Z",
  "latE3": -1283,
  "lngE3": 36822,
  "photoHash": "0x…"
}
```

Privacy choices:

- `collectorId` is `col_` plus 16 hex characters of `keccak256(salt:normalisedName)`. The salt is random, created once and kept on the server (never sent to a browser), so the ID cannot be turned back into a name by guessing.
- Coordinates are rounded to about 110 m.
- Only the photo's hash is included, never the photo. The photo itself is stored on the server for supervisors, which is more than when everything stayed on the collector's phone: keep the server and its backups private.
- Notes and real names are never part of a record.

## Merkle tree

Matches `verifyProof` in the `AttestationRegistry` template: each pair is hashed in sorted order (`keccak256(min ‖ max)`), so a proof is just the list of sibling hashes. An odd node at the end of a level moves up unchanged. Duplicate leaves are rejected. The leaf is double-hashed so an inner node cannot be passed off as a leaf.

This was checked against the compiled contract: roots of 1, 2, 3, 5, 8 and 11 leaves were anchored on an in-memory chain and every proof verified on-chain, while a forged leaf was rejected.

## Limits

- A hash proves integrity, not truth. Someone can weigh a bag of sand and photograph it.
- Supervisor review is in place. Still worth adding: random re-weighing audits, scale-with-display photos checked by a reviewer, QR codes that rotate, and flagging collectors whose weights differ sharply from the average for that bin.
- GPS can be spoofed on a rooted phone. The distance check raises the effort, nothing more.
- Data lives in one SQLite file on one server. If that disk is lost without a backup, so is the evidence and the salt. Back up `data/`, and export sealed batches.
- Timestamps for completion and review come from the server clock. The collector's device clock is not trusted. The chain adds an independent time once a batch is anchored.
- The server records which transaction anchored a batch but does not itself check the chain. The Verify page does that check.

## Phase 2: anchoring and public verification (testnet)

- **Anchor.** `anchorRoot(root, "smart-bin:<batchId>")` on the AttestationRegistry, sent from the user's wallet on Fuji (chain 43113). The registry rejects a root that is already anchored and any sender that is not an operator; the app shows both as plain messages.
- **Verify page.** Takes an exported batch and does not trust any hash in it: every leaf is recomputed from its record, checked against the root with the stored proof, then (if a registry address is given) the root is looked up with `getRoot` and each recomputed leaf is checked with the contract's own `verifyProof`.
- **What it shows.** The root existed on the registry from a given time, recorded by a given address. A tampered weight or date fails both the local and on-chain checks.
- **Tested** against a local chain with a chain ID of 43113, with the registry deployed by Jr.'s Studio's deploy script and a mock wallet: anchor, re-check, verify, tampered record, and an unknown root. **Not yet tried** with a real wallet on the live Fuji network.

## Still to do

- Mainnet only after a security review and a decision on who holds the operator key.
- Stablecoin payouts to collectors through a relayer. Needs a decision on off-ramps and local regulation first.
- Audit sampling (see Limits).
