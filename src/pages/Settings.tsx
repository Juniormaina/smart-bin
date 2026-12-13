import { useEffect, useState } from 'react';
import { Card } from '../components/Card';
import { useSmartBinContext } from '../context/SmartBinContext';
import { api, errorText } from '../lib/api';
import { addressUrl, isRegistryAddress } from '../lib/chain/registry';
import { downloadText } from '../lib/csv';

export const Settings = () => {
  const { settings, bins, reports, collections, batches, refresh } = useSmartBinContext();
  const [registry, setRegistry] = useState(settings.registryAddress ?? '');
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  useEffect(() => setRegistry(settings.registryAddress ?? ''), [settings.registryAddress]);

  const save = async (patch: Record<string, unknown>, okText: string) => {
    try {
      await api.patch('/settings', patch);
      setMessage({ ok: true, text: okText });
    } catch (e) {
      setMessage({ ok: false, text: errorText(e) });
    }
    await refresh();
  };

  const exportData = () =>
    downloadText(
      `smart-bin-data-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify({ app: 'smart-bin', exportedAt: new Date().toISOString(), bins, reports, collections, batches, settings }, null, 2),
      'application/json',
    );

  const registryValid = registry === '' || isRegistryAddress(registry);

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold text-slate-800">Settings</h2>
      {message && (
        <p role="status" className={`text-sm ${message.ok ? 'text-forest-green-700' : 'text-red-600'}`}>
          {message.text}
        </p>
      )}
      <Card title="Verification">
        <label className="flex items-start gap-3 text-slate-700">
          <input
            type="checkbox"
            checked={settings.demoMode}
            onChange={(e) => void save({ demoMode: e.target.checked }, e.target.checked ? 'Demo mode is on.' : 'Demo mode is off. Collectors must now be near the bin.')}
            className="mt-1"
          />
          <span>
            Demo mode
            <span className="block text-sm text-slate-500">
              Skips the check that the collector is standing near the bin, because the sample bins use made-up coordinates. Turn it off once every bin has real coordinates.
            </span>
          </span>
        </label>
      </Card>
      <Card title="Avalanche Fuji registry">
        <p className="text-sm text-slate-600 mb-3">
          Deploy the <b>Attestation Registry</b> template to Fuji with Jr.'s Studio, then paste its address here. Sealed batches can then be anchored on-chain by a supervisor. Testnet only.
        </p>
        <div className="flex gap-2">
          <input value={registry} onChange={(e) => setRegistry(e.target.value.trim())} placeholder="0x…" className="flex-grow border rounded p-2 font-mono text-sm" aria-label="Registry address" />
          <button
            disabled={!registryValid || registry === (settings.registryAddress ?? '')}
            onClick={() => void save({ registryAddress: registry }, 'Registry address saved.')}
            className="bg-forest-green-600 text-white px-3 py-2 rounded disabled:opacity-40"
          >
            Save
          </button>
        </div>
        {!registryValid && <p className="text-sm text-red-600 mt-1">That is not a valid address.</p>}
        {settings.registryAddress && (
          <a href={addressUrl(settings.registryAddress)} target="_blank" rel="noreferrer" className="text-sm text-forest-green-700 underline">
            View on the explorer
          </a>
        )}
      </Card>
      <Card title="Data">
        <p className="text-sm text-slate-600 mb-3">
          Data lives in the server's database (the <code>data</code> folder). Back that folder up. This download is a readable copy for your records. It includes collector names, so keep the file private.
        </p>
        <button onClick={exportData} className="border rounded-lg px-4 py-2 hover:bg-slate-50">
          Download a copy (JSON)
        </button>
      </Card>
    </div>
  );
};
