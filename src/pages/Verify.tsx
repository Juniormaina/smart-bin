import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Card } from '../components/Card';
import { checkBatch, parseBatch } from '../lib/verify/check';
import { friendlyError, isRegistryAddress, readRoot, verifyOnChain, addressUrl, type RootStatus } from '../lib/chain/registry';
import type { Batch } from '../types';

interface Result {
  batch: Batch;
  local: ReturnType<typeof checkBatch>;
  chain?: RootStatus;
  chainProofsOk?: boolean;
  chainError?: string;
}

export const Verify = () => {
  const [text, setText] = useState('');
  const [registry, setRegistry] = useState('');
  const [touched, setTouched] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Offer the organisation's registry address, unless the visitor has already typed their own.
  useEffect(() => {
    api.get<{ registryAddress?: string }>('/public/config').then((c) => !touched && c.registryAddress && setRegistry(c.registryAddress), () => undefined);
  }, [touched]);

  const run = async () => {
    setError('');
    setResult(null);
    const { batch, error: parseError } = parseBatch(text);
    if (!batch) return setError(parseError ?? 'Could not read the batch.');
    const res: Result = { batch, local: checkBatch(batch) };
    setBusy(true);
    if (registry) {
      if (!isRegistryAddress(registry)) {
        res.chainError = 'The registry address is not valid.';
      } else {
        try {
          res.chain = await readRoot(registry, batch.root);
          if (res.chain.exists) {
            const oks = await Promise.all(batch.leaves.map((l, i) => verifyOnChain(registry, batch.root, res.local.leaves[i].leaf, l.proof)));
            res.chainProofsOk = oks.every(Boolean);
          }
        } catch (e) {
          res.chainError = friendlyError(e);
        }
      }
    }
    setBusy(false);
    setResult(res);
  };

  const ok = (v: boolean) => <span className={v ? 'text-forest-green-700 font-semibold' : 'text-red-600 font-semibold'}>{v ? 'Yes' : 'No'}</span>;

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold text-slate-800">Verify a batch</h2>
      <p className="text-slate-600 max-w-3xl">
        Paste an exported batch. Every record is hashed again here and checked against the batch's Merkle root, so a changed weight or date is caught. If you add the registry address,
        the root is also looked up on Avalanche Fuji. This proves the records match what was sealed. It does not prove the waste was collected.
      </p>
      <Card title="Batch file">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder="Paste the exported batch JSON here" className="w-full border rounded p-2 font-mono text-xs" />
        <label className="block text-sm mt-3">
          Registry address on Fuji (optional)
          <input value={registry} onChange={(e) => { setTouched(true); setRegistry(e.target.value.trim()); }} placeholder="0x…" className="block w-full border rounded p-2 font-mono text-sm mt-1" />
        </label>
        <button onClick={run} disabled={!text.trim() || busy} className="mt-3 bg-forest-green-600 text-white px-4 py-2 rounded disabled:opacity-40">
          {busy ? 'Checking…' : 'Verify'}
        </button>
        {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
      </Card>

      {result && (
        <Card title="Result">
          <ul className="space-y-1 text-sm">
            <li>{result.batch.date}: {result.batch.count} collection(s), {result.batch.totalKg} kg</li>
            <li>Every record matches the root: {ok(result.local.rootOk)}</li>
            {result.local.leaves.some((l) => !l.valid) && (
              <li className="text-red-600">Failed records: {result.local.leaves.filter((l) => !l.valid).map((l) => l.collectionId).join(', ')}</li>
            )}
            {registry && !result.chainError && result.chain && (
              <>
                <li>Root anchored on Fuji: {ok(result.chain.exists)}</li>
                {result.chain.exists && (
                  <>
                    <li>Anchored {new Date((result.chain.timestamp ?? 0) * 1000).toLocaleString()} by <a className="underline" href={addressUrl(result.chain.by!)} target="_blank" rel="noreferrer">{result.chain.by!.slice(0, 10)}…</a></li>
                    <li>Registry contract confirms every proof: {ok(!!result.chainProofsOk)}</li>
                  </>
                )}
              </>
            )}
            {result.chainError && <li className="text-red-600">{result.chainError}</li>}
          </ul>
          <p className="text-xs font-mono break-all text-slate-500 mt-3">{result.batch.root}</p>
        </Card>
      )}
    </div>
  );
};
