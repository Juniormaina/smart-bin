import { Link } from 'react-router-dom';
import { useSmartBinContext } from '../context/SmartBinContext';
import { Card } from '../components/Card';
import { NEEDS_COLLECTION_AT } from '../lib/bins';
import { BarChart, Bar, Cell, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

const STATUS_COLOUR = { Normal: '#15803d', 'Needs Collection': '#84cc16', Overflowing: '#dc2626' } as const;

export const Dashboard = () => {
  const { bins, reports, collections } = useSmartBinContext();

  const needsCollection = bins.filter((b) => b.status === 'Needs Collection' || b.status === 'Overflowing').length;
  const openReports = reports.filter((r) => r.status !== 'Resolved').length;
  const completed = collections.filter((c) => c.status === 'Completed');
  const totalKg = completed.reduce((s, c) => s + (c.evidence?.weightKg ?? 0), 0);

  const chartData = [
    { name: 'Completed', count: completed.length },
    { name: 'Pending', count: collections.filter((c) => c.status === 'Pending').length },
    { name: 'In Progress', count: collections.filter((c) => c.status === 'In Progress').length },
  ];
  const fillData = bins.map((b) => ({ name: b.id, fill: b.fillLevel, status: b.status }));

  const urgent = bins
    .filter((b) => b.status !== 'Normal')
    .sort((a, b) => b.fillLevel - a.fillLevel)
    .slice(0, 5);
  const urgentReports = reports.filter((r) => r.status !== 'Resolved' && r.priority === 'High').slice(0, 5);

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold text-slate-800">Dashboard</h2>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
        <Card title="Total Bins">
          <p className="text-4xl font-bold text-forest-green-800">{bins.length}</p>
        </Card>
        <Card title="Needs Collection">
          <p className="text-4xl font-bold text-lime-600">{needsCollection}</p>
        </Card>
        <Card title="Open Reports">
          <p className="text-4xl font-bold text-slate-600">{openReports}</p>
        </Card>
        <Card title="Collections Done">
          <p className="text-4xl font-bold text-forest-green-800">{completed.length}</p>
        </Card>
        <Card title="Waste Collected">
          <p className="text-4xl font-bold text-forest-green-800">{totalKg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg</p>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Needs attention">
          {urgent.length === 0 && urgentReports.length === 0 ? (
            <p className="text-slate-500">Nothing urgent. Every bin is below {NEEDS_COLLECTION_AT}% full.</p>
          ) : (
            <ul className="space-y-2">
              {urgent.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 text-sm">
                  <span>
                    <b>{b.name}</b> <span className="text-slate-500">({b.id})</span> is {b.fillLevel}% full
                  </span>
                  <Link to={`/collections?bin=${b.id}`} className="text-forest-green-700 underline whitespace-nowrap">
                    Schedule pickup
                  </Link>
                </li>
              ))}
              {urgentReports.map((r) => (
                <li key={r.id} className="text-sm text-red-700">
                  High priority report on {r.binId}: {r.title}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Fill level by bin">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={fillData}>
                <XAxis dataKey="name" />
                <YAxis domain={[0, 100]} unit="%" />
                <Tooltip formatter={(v) => `${v}%`} />
                <Bar dataKey="fill" name="Fill level">
                  {fillData.map((d) => (
                    <Cell key={d.name} fill={STATUS_COLOUR[d.status]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card title="Collection Activity">
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <XAxis dataKey="name" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" fill="#15803d" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <p className="text-sm text-slate-500 italic">Note: All data is simulated for demonstration purposes.</p>
    </div>
  );
};
