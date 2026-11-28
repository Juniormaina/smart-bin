# Smart Bin

Waste monitoring and collection tracking for Kenyan communities. Bins report their fill level, residents report problems, and collectors record each pickup with proof.

This is a prototype: bins, sensors and locations are sample data stored in the browser (`localStorage`). There is no backend yet.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # verification library tests
npm run lint     # type-check
npm run build
```

## What's in it

| Page | Purpose |
| --- | --- |
| Dashboard | Overview of bins, reports and collections |
| Bins | Fill levels and status per bin |
| Reports | Overflow, dumping and damage reports |
| Collections | Task list. Completing a task records weight, bin code, photo and location |
| Verification | Seals each day's proven collections into one Merkle root and exports proofs |
| Verify | Paste an exported batch, recheck every record, and look the root up on Fuji |
| Impact | Waste collected (weighed) and waste verified |
| Settings | Demo mode, reset data |

## Verified collections (phase 1)

A collection only counts toward verified impact when it has evidence: a weight, the code printed on the bin, a photo, and a location near the bin. Each day's eligible collections are turned into hashes and combined into a single Merkle root. The design is in [docs/verification.md](docs/verification.md).

- Names, notes and photos never leave the device. Records use a pseudonymous collector ID and hashes.
- The root and proofs are compatible with the `AttestationRegistry` contract template in [Jr.'s Studio](https://github.com/Juniormaina/JR.-S-STUDIO), which verifies the same proofs on Avalanche.
## Anchoring on Avalanche Fuji (phase 2, testnet)

1. Deploy the **Attestation Registry** template to Fuji with Jr.'s Studio (`npm run deploy -- attestation-registry` there, with your own throwaway test key in its `.env`).
2. Paste the contract address in Smart Bin → Settings.
3. In Verification, seal a batch, then **Anchor on Fuji**. Your wallet (Core or MetaMask) signs the transaction. Smart Bin never sees a private key. The wallet must be the registry owner or an operator.
4. Share the exported batch. Anyone can paste it on the Verify page to recheck every record and confirm the root on-chain.

Only the 32-byte root and a label go on-chain. Set `VITE_FUJI_RPC_URL` at build time to use a different RPC.

## What this does not prove

A hash proves a record has not changed since it was sealed. It does not prove the waste was really collected. The checks (bin code, weighing photo, location, supervisor review, spot audits) make cheating harder and more costly, but they are not a guarantee. See the limits section in the docs.

## Project layout

```
src/lib/verify/   hashing, canonical JSON, records, eligibility, Merkle tree, daily batches
src/pages/        app pages
src/context/      shared state and local storage
tests/            vitest tests for the verification library
docs/             design notes
```
