import { useState } from 'react';
import { Card } from '../components/Card';
import { useSmartBinContext } from '../context/SmartBinContext';
import { addressUrl, isRegistryAddress } from '../lib/chain/registry';
import { makeBackup, parseBackup } from '../lib/backup';
import { downloadText } from '../lib/csv';

export const Settings = () => {
  const { settings, setSettings, bins, setBins, reports, setReports, collections, setCollections, batches, setBatches } = useSmartBinContext();
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  const resetData = () => {
    if (!window.confirm('Delete all bins, reports, collections and batches on this device?')) return;
    localStorage.clear();
    window.location.reload();
  };

  const exportBackup = () =>
    downloadText(
      `smart-bin-backup-${new Date().toISOString().slice(0, 10)}.json`,
      makeBackup({ bins, reports, collections, batches, settings }),
      'application/json',
    );

  const importBackup = async (file?: File) => {
    if (!file) return;
    try {
      const data = parseBackup(await file.text());
      if (!window.confirm('Replace everything on this device with the contents of this backup?')) return;
      setBins(data.bins);
      setReports(data.reports);
      setCollections(data.collections);
      setBatches(data.batches);
      setSettings(data.settings);
      setMessage({ ok: true, text: `Restored ${data.bins.length} bins, ${data.reports.length} reports and ${data.collections.length} collections.` });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'Could not read that file.' });
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold text-slate-800">Settings</h2>
      <Card title="Data Management">
        <p className="text-sm text-slate-600 mb-3">
          Everything lives in this browser. Download a backup before clearing your browser data or switching devices. The backup includes collector names, notes and photo previews, so keep the file private.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={exportBackup} className="border rounded-lg px-4 py-2 hover:bg-slate-50">
            Download backup
          </button>
          <label className="border rounded-lg px-4 py-2 hover:bg-slate-50 cursor-pointer">
            Restore from backup
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => {
                void importBackup(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
          <button onClick={resetData} className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700">
            Reset Demo Data
          </button>
        </div>
        {message && (
          <p role="status" className={`text-sm mt-3 ${message.ok ? 'text-forest-green-700' : 'text-red-600'}`}>
            {message.text}
          </p>
        )}
      </Card>
      <Card title="Verification">
        <label className="flex items-start gap-3 text-slate-700">
          <input
            type="checkbox"
            checked={settings.demoMode}
            onChange={(e) => setSettings((s) => ({ ...s, demoMode: e.target.checked }))}
            className="mt-1"
          />
          <span>
            Demo mode
            <span className="block text-sm text-slate-500">
              Skips the check that the collector is standing near the bin, because the sample bins use made-up coordinates. Turn it off when bins have real coordinates.
            </span>
          </span>
        </label>
      </Card>
      <Card title="Avalanche Fuji registry">
        <p className="text-sm text-slate-600 mb-3">
          Deploy the <b>Attestation Registry</b> template to Fuji with Jr.'s Studio, then paste its address here. Sealed batches can then be anchored on-chain. Testnet only.
        </p>
        <input
          value={settings.registryAddress ?? ''}
          onChange={(e) => setSettings((s) => ({ ...s, registryAddress: e.target.value.trim() || undefined }))}
          placeholder="0x…"
          className="w-full border rounded p-2 font-mono text-sm"
        />
        {settings.registryAddress &&
          (isRegistryAddress(settings.registryAddress) ? (
            <a href={addressUrl(settings.registryAddress)} target="_blank" rel="noreferrer" className="text-sm text-forest-green-700 underline">
              View on the explorer
            </a>
          ) : (
            <p className="text-sm text-red-600">That is not a valid address.</p>
          ))}
      </Card>
      <Card title="About Prototype">
        <p className="text-slate-600">
          This is a prototype application for waste management. All sensors, locations, and data are simulated and for demonstration purposes only.
        </p>
      </Card>
    </div>
  );
};
