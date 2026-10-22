import { useSmartBinContext } from '../context/SmartBinContext';
import { Card } from '../components/Card';

export const Impact = () => {
  const { collections } = useSmartBinContext();
  const completed = collections.filter(c => c.status === 'Completed').length;

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold text-slate-800">Impact</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card title="Collections Completed">
          <p className="text-5xl font-bold text-forest-green-800">{completed}</p>
        </Card>
        <Card title="Estimated Waste Diverted">
          <p className="text-5xl font-bold text-lime-600">~{completed * 50} kg</p>
          <p className="text-sm text-slate-500 mt-2">Based on 50kg average per collection.</p>
        </Card>
      </div>
    </div>
  );
};
