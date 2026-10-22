import { useSmartBinContext } from '../context/SmartBinContext';
import { Card } from '../components/Card';

export const Collections = () => {
  const { collections, setCollections } = useSmartBinContext();

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold text-slate-800">Collections</h2>
      <Card title="Task List">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b">
              <th className="p-3">Bin ID</th>
              <th className="p-3">Collector</th>
              <th className="p-3">Status</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {collections.map(c => (
              <tr key={c.id} className="border-b">
                <td className="p-3">{c.binId}</td>
                <td className="p-3">{c.collectorName}</td>
                <td className="p-3">{c.status}</td>
                <td className="p-3">
                  {c.status !== 'Completed' && (
                    <button
                      onClick={() => setCollections(prev => prev.map(x => x.id === c.id ? { ...x, status: 'Completed', completedAt: new Date().toISOString() } : x))}
                      className="bg-forest-green-600 text-white px-2 py-1 rounded text-sm hover:bg-forest-green-700"
                    >
                      Mark Complete
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
};
