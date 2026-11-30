import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSmartBinContext } from '../context/SmartBinContext';
import { Card } from '../components/Card';
import { clampFill, nextId, simulateSensorReadings, statusForFill } from '../lib/bins';
import type { Bin, BinStatus } from '../types';

const CATEGORIES: Bin['category'][] = ['General', 'Plastic', 'Organic', 'Metal'];
const STATUSES: BinStatus[] = ['Normal', 'Needs Collection', 'Overflowing'];

interface Form {
  id?: string;
  name: string;
  location: string;
  county: string;
  category: Bin['category'];
  fillLevel: string;
  lat: string;
  lng: string;
}

const emptyForm: Form = { name: '', location: '', county: '', category: 'General', fillLevel: '0', lat: '', lng: '' };

export const Bins = () => {
  const { bins, setBins, reports, setReports, collections, setCollections } = useSmartBinContext();
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState<string>();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'All' | BinStatus>('All');
  const [category, setCategory] = useState<'All' | Bin['category']>('All');
  const [county, setCounty] = useState('All');

  const counties = useMemo(() => Array.from(new Set(bins.map((b) => b.county))).sort(), [bins]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bins.filter(
      (b) =>
        (status === 'All' || b.status === status) &&
        (category === 'All' || b.category === category) &&
        (county === 'All' || b.county === county) &&
        (!q || [b.id, b.name, b.location, b.county].some((t) => t.toLowerCase().includes(q))),
    );
  }, [bins, search, status, category, county]);

  const startEdit = (bin: Bin) => {
    setError(undefined);
    setForm({
      id: bin.id,
      name: bin.name,
      location: bin.location,
      county: bin.county,
      category: bin.category,
      fillLevel: String(bin.fillLevel),
      lat: bin.lat === undefined ? '' : String(bin.lat),
      lng: bin.lng === undefined ? '' : String(bin.lng),
    });
  };

  const save = () => {
    if (!form) return;
    const name = form.name.trim();
    const location = form.location.trim();
    const countyName = form.county.trim();
    if (!name || !location || !countyName) return setError('Name, location and county are required.');
    const hasLat = form.lat.trim() !== '';
    const hasLng = form.lng.trim() !== '';
    if (hasLat !== hasLng) return setError('Enter both latitude and longitude, or leave both empty.');
    const lat = hasLat ? Number(form.lat) : undefined;
    const lng = hasLng ? Number(form.lng) : undefined;
    if (lat !== undefined && !(lat >= -90 && lat <= 90)) return setError('Latitude must be between -90 and 90.');
    if (lng !== undefined && !(lng >= -180 && lng <= 180)) return setError('Longitude must be between -180 and 180.');
    const fill = Number(form.fillLevel);
    if (!Number.isFinite(fill) || fill < 0 || fill > 100) return setError('Fill level must be between 0 and 100.');
    const fillLevel = clampFill(fill);
    const now = new Date().toISOString();
    const fields = { name, location, county: countyName, category: form.category, fillLevel, status: statusForFill(fillLevel), lat, lng, lastUpdated: now };

    if (form.id) {
      setBins((prev) => prev.map((b) => (b.id === form.id ? { ...b, ...fields } : b)));
    } else {
      setBins((prev) => [...prev, { id: nextId('B', prev.map((b) => b.id)), ...fields }]);
    }
    setForm(null);
    setError(undefined);
  };

  const remove = (bin: Bin) => {
    if (collections.some((c) => c.binId === bin.id && c.status === 'Completed')) {
      window.alert(`${bin.id} has completed collections, so it is kept for the records. You can edit it instead.`);
      return;
    }
    if (!window.confirm(`Delete ${bin.name} (${bin.id}) and its open reports and scheduled collections?`)) return;
    setBins((prev) => prev.filter((b) => b.id !== bin.id));
    setReports((prev) => prev.filter((r) => r.binId !== bin.id));
    // Completed collections block deletion above, so only scheduled and in-progress ones remain here.
    setCollections((prev) => prev.filter((c) => c.binId !== bin.id));
  };

  const simulate = () => {
    const result = simulateSensorReadings(bins, reports);
    setBins(result.bins);
    if (result.newReports.length) setReports((prev) => [...result.newReports, ...prev]);
  };

  const setFill = (bin: Bin, fillLevel: number) =>
    setBins((prev) =>
      prev.map((x) => (x.id === bin.id ? { ...x, fillLevel, status: statusForFill(fillLevel), lastUpdated: new Date().toISOString() } : x)),
    );

  const input = 'block w-full border rounded p-2 mt-1';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-bold text-slate-800">Bins</h2>
        <div className="flex gap-2">
          <button onClick={simulate} className="border rounded-lg px-3 py-2 hover:bg-white" title="Adds a random amount to every bin, like a sensor update">
            Simulate sensor readings
          </button>
          <button
            onClick={() => {
              setError(undefined);
              setForm({ ...emptyForm });
            }}
            className="bg-forest-green-600 text-white px-3 py-2 rounded-lg hover:bg-forest-green-700"
          >
            Add bin
          </button>
        </div>
      </div>

      {form && (
        <Card title={form.id ? `Edit ${form.id}` : 'New bin'}>
          <div className="grid md:grid-cols-3 gap-3">
            <label className="text-sm">
              Name
              <input className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label className="text-sm">
              Location
              <input className={input} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </label>
            <label className="text-sm">
              County
              <input className={input} value={form.county} onChange={(e) => setForm({ ...form, county: e.target.value })} />
            </label>
            <label className="text-sm">
              Category
              <select className={input} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Bin['category'] })}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Latitude (optional)
              <input className={input} inputMode="decimal" value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} placeholder="-1.2833" />
            </label>
            <label className="text-sm">
              Longitude (optional)
              <input className={input} inputMode="decimal" value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} placeholder="36.8219" />
            </label>
            <label className="text-sm md:col-span-3">
              Fill level: {form.fillLevel}%
              <input
                type="range"
                min="0"
                max="100"
                value={form.fillLevel}
                onChange={(e) => setForm({ ...form, fillLevel: e.target.value })}
                className="block w-full mt-1"
              />
            </label>
          </div>
          <p className="text-sm text-slate-500 mt-2">Coordinates let the app check that a collector is standing at the bin when demo mode is off.</p>
          {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
          <div className="flex gap-2 mt-3">
            <button onClick={save} className="bg-forest-green-600 text-white px-3 py-2 rounded hover:bg-forest-green-700">
              {form.id ? 'Save changes' : 'Add bin'}
            </button>
            <button
              onClick={() => {
                setForm(null);
                setError(undefined);
              }}
              className="px-3 py-2 rounded border hover:bg-white"
            >
              Cancel
            </button>
          </div>
        </Card>
      )}

      <Card title={`All Bins (${visible.length}${visible.length !== bins.length ? ` of ${bins.length}` : ''})`}>
        <div className="flex flex-wrap gap-2 mb-4">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, id or place"
            aria-label="Search bins"
            className="border rounded p-2 flex-grow min-w-48"
          />
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Filter by status" className="border rounded p-2">
            <option value="All">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select value={category} onChange={(e) => setCategory(e.target.value as typeof category)} aria-label="Filter by category" className="border rounded p-2">
            <option value="All">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select value={county} onChange={(e) => setCounty(e.target.value)} aria-label="Filter by county" className="border rounded p-2">
            <option value="All">All counties</option>
            {counties.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        {visible.length === 0 ? (
          <p className="text-slate-500">No bins match.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b">
                  <th className="p-3">ID</th>
                  <th className="p-3">Name</th>
                  <th className="p-3">Location</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Fill Level</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((bin) => (
                  <tr key={bin.id} className="border-b align-top">
                    <td className="p-3">{bin.id}</td>
                    <td className="p-3">{bin.name}</td>
                    <td className="p-3">
                      {bin.location}
                      <div className="text-xs text-slate-500">{bin.county}</div>
                    </td>
                    <td className="p-3">{bin.category}</td>
                    <td className="p-3 min-w-36">
                      <div className="h-2 rounded bg-slate-200 overflow-hidden" aria-hidden>
                        <div
                          className={`h-full ${bin.status === 'Overflowing' ? 'bg-red-500' : bin.status === 'Needs Collection' ? 'bg-lime-500' : 'bg-forest-green-600'}`}
                          style={{ width: `${bin.fillLevel}%` }}
                        />
                      </div>
                      <div className="text-sm mt-1">{bin.fillLevel}%</div>
                    </td>
                    <td className={`p-3 font-semibold ${bin.status === 'Overflowing' ? 'text-red-600' : bin.status === 'Needs Collection' ? 'text-lime-600' : 'text-slate-600'}`}>
                      {bin.status}
                    </td>
                    <td className="p-3 space-x-2 whitespace-nowrap">
                      <button onClick={() => setFill(bin, 0)} className="bg-slate-200 text-slate-800 px-2 py-1 rounded text-sm hover:bg-slate-300">
                        Emptied
                      </button>
                      <button onClick={() => setFill(bin, 100)} className="bg-red-100 text-red-800 px-2 py-1 rounded text-sm hover:bg-red-200">
                        Overflow
                      </button>
                      <Link to={`/collections?bin=${bin.id}`} className="inline-block bg-lime-100 text-lime-900 px-2 py-1 rounded text-sm hover:bg-lime-200">
                        Schedule
                      </Link>
                      <button onClick={() => startEdit(bin)} className="px-2 py-1 rounded text-sm border hover:bg-white">
                        Edit
                      </button>
                      <button onClick={() => remove(bin)} className="px-2 py-1 rounded text-sm border border-red-200 text-red-700 hover:bg-red-50">
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
