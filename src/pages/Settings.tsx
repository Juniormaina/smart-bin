import { Card } from '../components/Card';
import { useSmartBinContext } from '../context/SmartBinContext';
import { addressUrl, isRegistryAddress } from '../lib/chain/registry';

export const Settings = () => {
  const { settings, setSettings } = useSmartBinContext();
  const resetData = () => {
    localStorage.clear();
    window.location.reload();
  };

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold text-slate-800">Settings</h2>
      <Card title="Data Management">
        <button onClick={resetData} className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700">
          Reset Demo Data
        </button>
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
