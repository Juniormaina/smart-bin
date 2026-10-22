import { useSmartBinContext } from '../context/SmartBinContext';
import { Card } from '../components/Card';

export const Bins = () => {
  const { bins, setBins } = useSmartBinContext();

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold text-slate-800">Bins</h2>
      <Card title="All Bins">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b">
              <th className="p-3">ID</th>
              <th className="p-3">Name</th>
              <th className="p-3">Location</th>
              <th className="p-3">Fill Level</th>
              <th className="p-3">Status</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {bins.map(bin => (
              <tr key={bin.id} className="border-b">
                <td className="p-3">{bin.id}</td>
                <td className="p-3">{bin.name}</td>
                <td className="p-3">{bin.location}</td>
                <td className="p-3">{bin.fillLevel}%</td>
                <td className={`p-3 font-semibold ${bin.status === 'Overflowing' ? 'text-red-600' : bin.status === 'Needs Collection' ? 'text-lime-600' : 'text-slate-600'}`}>
                  {bin.status}
                </td>
                <td className="p-3 space-x-2">
                  <button
                    onClick={() => setBins(prev => prev.map(x => x.id === bin.id ? { ...x, fillLevel: 0, status: 'Normal', lastUpdated: new Date().toISOString() } : x))}
                    className="bg-slate-200 text-slate-800 px-2 py-1 rounded text-sm hover:bg-slate-300"
                  >
                    Pickup
                  </button>
                  <button
                    onClick={() => setBins(prev => prev.map(x => x.id === bin.id ? { ...x, fillLevel: 100, status: 'Overflowing', lastUpdated: new Date().toISOString() } : x))}
                    className="bg-red-100 text-red-800 px-2 py-1 rounded text-sm hover:bg-red-200"
                  >
                    Overflow
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
};
