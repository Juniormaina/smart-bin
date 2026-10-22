import { Card } from '../components/Card';

export const Settings = () => {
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
      <Card title="About Prototype">
        <p className="text-slate-600">
          This is a prototype application for waste management. All sensors, locations, and data are simulated and for demonstration purposes only.
        </p>
      </Card>
    </div>
  );
};
