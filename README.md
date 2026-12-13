# Smart Bin

Waste monitoring and collection tracking for Kenyan communities. Bins report their fill level, residents report problems, and collectors record each pickup with proof.

Staff sign in and see only what their role allows. Residents can report a problem without an account. Data is stored on the server in SQLite. Sensor readings are still simulated.

| Role | Can do |
| --- | --- |
| Collector | See and complete their own tasks, with photo, weight, bin code and location |
| Supervisor | Schedule work, review evidence (approve or send back), update bins and reports, seal batches, anchor them on Fuji |
| Administrator | Everything a supervisor can, plus bins, users and settings |
| Anyone | Report a bin problem at `/report`. Check an exported batch at `/verify` |

## Run it

```bash
npm install
npm run dev      # website on http://localhost:3000, API on :3001
npm test         # library and server tests
npm run lint     # type-check
npm run lint     # type-check
npm run build
```

## What's in it

| Page | Purpose |
| --- | --- |
| Dashboard (staff) | Totals, bins that need attention, fill level per bin, collection activity |
| Bins | Everyone can look. Staff mark emptied or overflowing, simulate sensor readings (new overflows raise a report) and schedule a pickup. Admins add, edit and delete |
| Reports (staff) | Resident, sensor and staff reports. Set priority, move through Open, In Progress and Resolved |
| Collections | Staff schedule a collection (or one for every bin that needs it) and review evidence. Collectors start and complete their own tasks, which empties the bin |
| Verification (staff) | Seals each day's proven collections into one Merkle root and exports proofs |
| Verify | Paste an exported batch, recheck every record, and look the root up on Fuji |
| Impact (staff) | Waste collected and verified, split by category and county. CSV export |
| Users, Settings (admin) | Accounts and roles. Demo mode, Fuji registry address, data export |

Bin status follows the fill level: 70% and above needs collection, 90% and above is overflowing.

## Running it for real

```bash
npm install
npm run build
npm start        # website and API together on http://localhost:3000
```

Open it and create the administrator on first run. Needs Node 22.13 or newer (it uses the built-in `node:sqlite`).

- **Data** is in `./data` (override with `DATA_DIR`). Back that folder up. On hosts with a temporary disk, mount a persistent volume there or you will lose everything on restart.
- **HTTPS is required** in real use. Cookies are `Secure` when `NODE_ENV=production`, so signing in over plain http will not work. Behind a reverse proxy, set `TRUST_PROXY=1`.
- Passwords are hashed with scrypt. Sign-in and the public report form are rate limited per address.
- Turn **demo mode off** in Settings once bins have real coordinates, so the distance check applies.

## Verified collections (phase 1)

A collection only counts toward verified impact when it has evidence (a weight, the code printed on the bin, a photo, and a location near the bin) **and a supervisor has approved it**. A supervisor can send it back with a reason, and cannot review their own work. Each day's approved collections are turned into hashes and combined into a single Merkle root. The design is in [docs/verification.md](docs/verification.md).

- Names, notes and photos stay on the server, and only the collector who took a photo and staff can see it. Exported records use a pseudonymous collector ID and hashes.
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
