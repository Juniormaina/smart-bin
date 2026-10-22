import { useSmartBinContext } from '../context/SmartBinContext';
import { Card } from '../components/Card';

export const Reports = () => {
  const { reports } = useSmartBinContext();

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold text-slate-800">Waste Reports</h2>
      <Card title="Active Reports">
        {reports.length === 0 ? <p>No active reports.</p> : (
          <table className="w-full text-left">
            <thead>
              <tr className="border-b">
                <th className="p-3">Title</th>
                <th className="p-3">Bin ID</th>
                <th className="p-3">Priority</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {reports.map(report => (
                <tr key={report.id} className="border-b">
                  <td className="p-3">{report.title}</td>
                  <td className="p-3">{report.binId}</td>
                  <td className="p-3">{report.priority}</td>
                  <td className="p-3">{report.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
};
