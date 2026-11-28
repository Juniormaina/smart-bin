import { useState } from 'react';
import { useSmartBinContext } from '../context/SmartBinContext';
import { Card } from '../components/Card';
import { buildBatch, pendingDays } from '../lib/verify/batch';
import { INELIGIBLE_TEXT, checkEligibility } from '../lib/verify/record';
import { verifyProof } from '../lib/verify/merkle';
import { anchorRoot, friendlyError, isRegistryAddress, readRoot, txUrl, FUJI_CHAIN_ID } from '../lib/chain/registry';
import type { Batch } from '../types';

const download = (name: string, data: unknown) => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
};

export const Verification = () => {
  const { collections, setCollections, bins, batches, setBatches, settings, salt } = useSmartBinContext();
  const [openBatch, setOpenBatch] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Record<string, string>>({});
  const registry = settings.registryAddress && isRegistryAddress(settings.registryAddress) ? settings.registryAddress : undefined;
  const say = (id: string, text: string) => setMsg((m) => ({ ...m, [id]: text }));

  const anchor = async (b: Batch) => {
    if (!registry) return;
    setBusy(b.id);
    say(b.id, 'Confirm the transaction in your wallet…');
    try {
      const { hash } = await anchorRoot(registry, b.root, `smart-bin:${b.id}`);
      setBatches((prev) => prev.map((x) => (x.id === b.id ? { ...x, anchor: { txHash: hash, registry, chainId: FUJI_CHAIN_ID, anchoredAt: new Date().toISOString() } } : x)));
      say(b.id, '');
    } catch (e) {
      say(b.id, friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const recheck = async (b: Batch) => {
    if (!registry) return;
    setBusy(b.id);
    try {
      const r = await readRoot(registry, b.root);
      say(b.id, r.exists ? `Found on-chain, recorded ${new Date((r.timestamp ?? 0) * 1000).toLocaleString()}.` : 'This root is not on the registry yet.');
    } catch (e) {
      say(b.id, friendlyError(e));
    } finally {
      setBusy(null);
    }
  };
  const pending = pendingDays(collections, bins, settings.demoMode);
  const blocked = collections
    .filter((c) => c.status === 'Completed' && !c.batchId)
    .map((c) => ({ c, why: checkEligibility(c, bins.find((b) => b.id === c.binId), settings.demoMode) }))
    .filter((x) => x.why !== null);

  const seal = (day: string) => {
    const { batch, collectionIds } = buildBatch(day, pending[day], bins, salt);
    setBatches((prev) => [batch, ...prev]);
    setCollections((prev) => prev.map((c) => (collectionIds.includes(c.id) ? { ...c, batchId: batch.id } : c)));
  };

  const exportable = (b: Batch) => ({
    note: 'Public verification data. Contains pseudonymous IDs and hashes only: no names, notes or photos.',
    ...b,
  });

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold text-slate-800">Verification</h2>
      <p className="text-slate-600 max-w-3xl">
        Each day's proven collections are combined into one fingerprint (a Merkle root). The root is what will be anchored on Avalanche in the next phase.
        Anyone holding a single record can check it against the root without seeing any other record, and no personal data is ever published.
      </p>

      <Card title="Ready to seal">
        {Object.keys(pending).length === 0 ? (
          <p className="text-slate-500">Nothing ready. Complete a collection with weight, bin code, photo and location first.</p>
        ) : (
          <ul className="space-y-2">
            {Object.entries(pending).sort().map(([day, list]) => (
              <li key={day} className="flex items-center justify-between">
                <span>
                  {day} (UTC): {list.length} collection(s), {list.reduce((s, c) => s + (c.evidence?.weightKg ?? 0), 0).toFixed(1)} kg
                </span>
                <button onClick={() => seal(day)} className="bg-forest-green-600 text-white px-3 py-1 rounded hover:bg-forest-green-700">
                  Seal batch
                </button>
              </li>
            ))}
          </ul>
        )}
        {blocked.length > 0 && (
          <div className="mt-4 text-sm text-amber-700">
            Not included: {blocked.map(({ c, why }) => `${c.id} (${INELIGIBLE_TEXT[why!]})`).join(', ')}
          </div>
        )}
      </Card>

      <Card title="Sealed batches">
        {batches.length === 0 ? (
          <p className="text-slate-500">No batches yet.</p>
        ) : (
          <div className="space-y-4">
            {batches.map((b) => (
              <div key={b.id} className="border rounded p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{b.date} · {b.count} collection(s) · {b.totalKg.toFixed(1)} kg</p>
                    <p className="text-xs font-mono break-all text-slate-500">{b.root}</p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button onClick={() => setOpenBatch(openBatch === b.id ? null : b.id)} className="border rounded px-2 py-1 text-sm">
                      {openBatch === b.id ? 'Hide' : 'Details'}
                    </button>
                    {b.anchor ? (
                      <button onClick={() => recheck(b)} disabled={busy === b.id} className="border rounded px-2 py-1 text-sm">
                        Check on-chain
                      </button>
                    ) : (
                      <button
                        onClick={() => anchor(b)}
                        disabled={!registry || busy === b.id}
                        title={registry ? 'Record this root on Avalanche Fuji' : 'Add the registry address in Settings first'}
                        className="bg-forest-green-600 text-white rounded px-2 py-1 text-sm disabled:opacity-40"
                      >
                        Anchor on Fuji
                      </button>
                    )}
                    <button onClick={() => download(`${b.id}.json`, exportable(b))} className="border rounded px-2 py-1 text-sm">
                      Export
                    </button>
                  </div>
                </div>
                {b.anchor && (
                  <p className="text-sm text-forest-green-700 mt-2">
                    Anchored on Fuji. <a className="underline" href={txUrl(b.anchor.txHash)} target="_blank" rel="noreferrer">View transaction</a>
                  </p>
                )}
                {msg[b.id] && <p className="text-sm text-slate-600 mt-2">{msg[b.id]}</p>}
                {openBatch === b.id && (
                  <table className="w-full text-sm mt-3">
                    <thead>
                      <tr className="text-left border-b">
                        <th className="py-1">Collection</th>
                        <th>Bin</th>
                        <th>kg</th>
                        <th>Proof</th>
                      </tr>
                    </thead>
                    <tbody>
                      {b.leaves.map((l) => (
                        <tr key={l.collectionId} className="border-b">
                          <td className="py-1">{l.collectionId}</td>
                          <td>{l.record.binId}</td>
                          <td>{l.record.weightGrams / 1000}</td>
                          <td>{verifyProof(b.root, l.leaf, l.proof) ? 'Valid' : 'Invalid'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
