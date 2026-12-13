import { useMemo, useState } from 'react';
import { useSmartBinContext } from '../context/SmartBinContext';
import { Card } from '../components/Card';
import { api, errorText } from '../lib/api';
import type { WasteReport } from '../types';

const CATEGORIES: WasteReport['category'][] = ['Overflowing', 'Illegal Dumping', 'Damaged', 'Other'];
const PRIORITIES: WasteReport['priority'][] = ['Low', 'Medium', 'High'];
const STATUSES: WasteReport['status'][] = ['Open', 'In Progress', 'Resolved'];
const PRIORITY_ORDER: Record<WasteReport['priority'], number> = { High: 0, Medium: 1, Low: 2 };

interface Form {
  binId: string;
  category: WasteReport['category'];
  priority: WasteReport['priority'];
  title: string;
  description: string;
}

export const Reports = () => {
  const { reports, bins, user, refresh } = useSmartBinContext();
  const isAdmin = user?.role === 'admin';
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Form>({ binId: '', category: 'Overflowing', priority: 'Medium', title: '', description: '' });
  const [error, setError] = useState<string>();
  const [filter, setFilter] = useState<'All' | WasteReport['status']>('All');

  const visible = useMemo(
    () =>
      reports
        .filter((r) => filter === 'All' || r.status === filter)
        .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || b.createdAt.localeCompare(a.createdAt)),
    [reports, filter],
  );

  const submit = async () => {
    if (!form.binId) return setError('Choose the bin this report is about.');
    if (!form.title.trim()) return setError('Give the report a short title.');
    try {
      await api.post('/reports', { ...form, title: form.title.trim(), description: form.description.trim() });
    } catch (e) {
      return setError(errorText(e));
    }
    setForm({ binId: '', category: 'Overflowing', priority: 'Medium', title: '', description: '' });
    setError(undefined);
    setShowForm(false);
    await refresh();
  };

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      setError(undefined);
    } catch (e) {
      setError(errorText(e));
    }
    await refresh();
  };
  const setStatus = (id: string, status: WasteReport['status']) => act(() => api.patch(`/reports/${id}`, { status }));

  const input = 'block w-full border rounded p-2 mt-1';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-bold text-slate-800">Waste Reports</h2>
        <button onClick={() => setShowForm((s) => !s)} className="bg-forest-green-600 text-white px-3 py-2 rounded-lg hover:bg-forest-green-700">
          {showForm ? 'Close form' : 'Report a problem'}
        </button>
      </div>

      {showForm && (
        <Card title="New report">
          <div className="grid md:grid-cols-3 gap-3">
            <label className="text-sm">
              Bin
              <select className={input} value={form.binId} onChange={(e) => setForm({ ...form, binId: e.target.value })}>
                <option value="">Choose a bin…</option>
                {bins.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.id} · {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Type
              <select className={input} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Form['category'] })}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Priority
              <select className={input} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Form['priority'] })}>
                {PRIORITIES.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <label className="text-sm md:col-span-3">
              Title
              <input className={input} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </label>
            <label className="text-sm md:col-span-3">
              What did you see?
              <textarea className={input} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </label>
          </div>
          {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
          <button onClick={() => void submit()} className="mt-3 bg-forest-green-600 text-white px-3 py-2 rounded hover:bg-forest-green-700">
            Submit report
          </button>
        </Card>
      )}

      {!showForm && error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <Card title={`Reports (${visible.length})`}>
        <div className="flex gap-2 mb-4" role="group" aria-label="Filter by status">
          {(['All', ...STATUSES] as const).map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`px-3 py-1 rounded-full text-sm border ${filter === s ? 'bg-slate-800 text-white border-slate-800' : 'hover:bg-slate-100'}`}
            >
              {s}
            </button>
          ))}
        </div>
        {visible.length === 0 ? (
          <p className="text-slate-500">No reports here.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b">
                  <th className="p-3">Report</th>
                  <th className="p-3">Bin</th>
                  <th className="p-3">Priority</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Update</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((report) => {
                  const bin = bins.find((b) => b.id === report.binId);
                  return (
                    <tr key={report.id} className="border-b align-top">
                      <td className="p-3">
                        <div className="font-medium">{report.title}</div>
                        <div className="text-xs text-slate-500">
                          {report.category} · {new Date(report.createdAt).toLocaleString()}
                          {report.source === 'public' && ' · from a resident'}
                          {report.source === 'sensor' && ' · from a sensor'}
                        </div>
                        {report.description && <div className="text-sm text-slate-600 mt-1">{report.description}</div>}
                      </td>
                      <td className="p-3">
                        {report.binId}
                        {bin && <div className="text-xs text-slate-500">{bin.name}</div>}
                      </td>
                      <td className={`p-3 font-semibold ${report.priority === 'High' ? 'text-red-600' : report.priority === 'Medium' ? 'text-amber-600' : 'text-slate-600'}`}>
                        {report.priority}
                      </td>
                      <td className="p-3">{report.status}</td>
                      <td className="p-3">
                        <select
                          value={report.status}
                          onChange={(e) => void setStatus(report.id, e.target.value as WasteReport['status'])}
                          aria-label={`Status of ${report.title}`}
                          className="border rounded p-1 text-sm"
                        >
                          {STATUSES.map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                        {isAdmin && (
                          <button
                            onClick={() => window.confirm('Delete this report?') && void act(() => api.del(`/reports/${report.id}`))}
                            className="ml-2 text-sm text-red-700 hover:underline"
                          >
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
