import { useMemo } from 'react';
import { useSmartBinContext } from '../context/SmartBinContext';
import { Card } from '../components/Card';
import { downloadText, toCsv } from '../lib/csv';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

const round1 = (n: number) => Math.round(n * 10) / 10;

export const Impact = () => {
  const { collections, batches, bins } = useSmartBinContext();
  const completed = collections.filter((c) => c.status === 'Completed');
  const measured = completed.filter((c) => c.evidence);
  const totalKg = measured.reduce((s, c) => s + (c.evidence?.weightKg ?? 0), 0);
  const verified = collections.filter((c) => c.batchId);
  const verifiedKg = verified.reduce((s, c) => s + (c.evidence?.weightKg ?? 0), 0);

  const { byCategory, byCounty } = useMemo(() => {
    const cat = new Map<string, number>();
    const cty = new Map<string, number>();
    for (const c of measured) {
      const bin = bins.find((b) => b.id === c.binId);
      if (!bin) continue;
      const kg = c.evidence?.weightKg ?? 0;
      cat.set(bin.category, (cat.get(bin.category) ?? 0) + kg);
      cty.set(bin.county, (cty.get(bin.county) ?? 0) + kg);
    }
    const toRows = (m: Map<string, number>) => [...m].map(([name, kg]) => ({ name, kg: round1(kg) })).sort((a, b) => b.kg - a.kg);
    return { byCategory: toRows(cat), byCounty: toRows(cty) };
  }, [measured, bins]);

  const exportCsv = () => {
    const rows: (string | number | undefined)[][] = [['collection', 'bin', 'bin name', 'category', 'county', 'completed at', 'weight kg', 'verified batch']];
    for (const c of completed) {
      const bin = bins.find((b) => b.id === c.binId);
      rows.push([c.id, c.binId, bin?.name, bin?.category, bin?.county, c.completedAt, c.evidence?.weightKg, c.batchId]);
    }
    downloadText(`smart-bin-collections-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows), 'text/csv');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-bold text-slate-800">Impact</h2>
        <button onClick={exportCsv} disabled={completed.length === 0} className="border rounded-lg px-3 py-2 hover:bg-white disabled:opacity-50">
          Export collections (CSV)
        </button>
      </div>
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
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[
          { title: 'Waste collected by category (kg)', rows: byCategory },
          { title: 'Waste collected by county (kg)', rows: byCounty },
        ].map(({ title, rows }) => (
          <Card key={title} title={title}>
            {rows.length === 0 ? (
              <p className="text-slate-500">Complete a collection with a weight to see this.</p>
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={rows}>
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip formatter={(v) => `${v} kg`} />
                    <Bar dataKey="kg" fill="#15803d" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
};
