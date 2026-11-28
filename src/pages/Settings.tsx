import { Card } from '../components/Card';
import { useSmartBinContext } from '../context/SmartBinContext';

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
      <Card title="About Prototype">
        <p className="text-slate-600">
          This is a prototype application for waste management. All sensors, locations, and data are simulated and for demonstration purposes only.
        </p>
      </Card>
    </div>
  );
};
