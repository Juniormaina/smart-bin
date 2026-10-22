import { useSmartBinContext } from '../context/SmartBinContext';
import { Card } from '../components/Card';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

export const Dashboard = () => {
  const { bins, reports, collections } = useSmartBinContext();

  const needsCollection = bins.filter(b => b.status === 'Needs Collection' || b.status === 'Overflowing').length;
  const openReports = reports.filter(r => r.status === 'Open').length;
  const completedCollections = collections.filter(c => c.status === 'Completed').length;

  const chartData = [
    { name: 'Completed', count: collections.filter(c => c.status === 'Completed').length },
    { name: 'Pending', count: collections.filter(c => c.status === 'Pending').length },
    { name: 'In Progress', count: collections.filter(c => c.status === 'In Progress').length },
  ];

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold text-slate-800">Dashboard</h2>
      
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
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
          <p className="text-4xl font-bold text-forest-green-800">{completedCollections}</p>
        </Card>
      </div>

      <Card title="Collection Activity">
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <XAxis dataKey="name" />
              <YAxis />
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
