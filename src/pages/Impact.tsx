import { useSmartBinContext } from '../context/SmartBinContext';
import { Card } from '../components/Card';

export const Impact = () => {
  const { collections, batches } = useSmartBinContext();
  const completed = collections.filter((c) => c.status === 'Completed');
  const measured = completed.filter((c) => c.evidence);
  const totalKg = measured.reduce((s, c) => s + (c.evidence?.weightKg ?? 0), 0);
  const verified = collections.filter((c) => c.batchId);
  const verifiedKg = verified.reduce((s, c) => s + (c.evidence?.weightKg ?? 0), 0);

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold text-slate-800">Impact</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card title="Collections Completed">
          <p className="text-5xl font-bold text-forest-green-800">{completed.length}</p>
        </Card>
        <Card title="Waste Collected">
          <p className="text-5xl font-bold text-lime-600">{totalKg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg</p>
          <p className="text-sm text-slate-500 mt-2">
            Weighed at pickup. {completed.length - measured.length > 0 && `${completed.length - measured.length} older collection(s) have no weight and are not counted.`}
          </p>
        </Card>
        <Card title="Verified">
          <p className="text-5xl font-bold text-forest-green-800">{verifiedKg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg</p>
          <p className="text-sm text-slate-500 mt-2">
            {verified.length} collection(s) in {batches.length} daily batch(es).
          </p>
        </Card>
      </div>
    </div>
  );
};
