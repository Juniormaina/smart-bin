import { Fragment, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSmartBinContext } from '../context/SmartBinContext';
import { Card } from '../components/Card';
import { nextId } from '../lib/bins';
import { processPhoto } from '../lib/verify/photo';
import { distanceMeters } from '../lib/verify/geo';
import { INELIGIBLE_TEXT, MAX_DISTANCE_M, checkEligibility, makeCollectorId } from '../lib/verify/record';
import type { Collection, CollectionEvidence } from '../types';

interface Draft {
  weight: string;
  code: string;
  photo?: { hash: `0x${string}`; thumb?: string };
  pos?: { lat: number; lng: number; accuracy: number };
  busy?: string;
  error?: string;
}

export const Collections = () => {
  const { collections, setCollections, bins, setBins, settings, salt } = useSmartBinContext();
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>({ weight: '', code: '' });
  const [params, setParams] = useSearchParams();
  const [schedBin, setSchedBin] = useState(params.get('bin') ?? '');
  const [schedCollector, setSchedCollector] = useState('');
  const [schedDate, setSchedDate] = useState(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  });
  const [schedError, setSchedError] = useState<string>();
  const [filter, setFilter] = useState<'All' | Collection['status']>('All');

  const hasOpenTask = (binId: string) => collections.some((c) => c.binId === binId && c.status !== 'Completed');

  const schedule = () => {
    if (!schedBin) return setSchedError('Choose a bin.');
    if (!schedCollector.trim()) return setSchedError('Enter the collector’s name.');
    if (!schedDate || Number.isNaN(new Date(schedDate).getTime())) return setSchedError('Pick a date and time.');
    if (hasOpenTask(schedBin) && !window.confirm(`${schedBin} already has an open collection. Schedule another?`)) return;
    setCollections((prev) => [
      ...prev,
      {
        id: nextId('C', prev.map((c) => c.id)),
        binId: schedBin,
        collectorName: schedCollector.trim(),
        scheduledDate: new Date(schedDate).toISOString(),
        status: 'Pending',
      },
    ]);
    setSchedError(undefined);
    setSchedBin('');
    if (params.has('bin')) setParams({}, { replace: true });
  };

  /** One task for every bin that needs collecting and has none scheduled yet. */
  const scheduleAllDue = () => {
    if (!schedCollector.trim()) return setSchedError('Enter the collector’s name first.');
    const due = bins.filter((b) => b.status !== 'Normal' && !hasOpenTask(b.id));
    if (due.length === 0) return setSchedError('Every bin that needs collecting already has a task.');
    const when = new Date(schedDate);
    const scheduledDate = (Number.isNaN(when.getTime()) ? new Date() : when).toISOString();
    setCollections((prev) => {
      const ids = prev.map((c) => c.id);
      const added: Collection[] = [];
      for (const b of due) {
        added.push({
          id: nextId('C', [...ids, ...added.map((c) => c.id)]),
          binId: b.id,
          collectorName: schedCollector.trim(),
          scheduledDate,
          status: 'Pending',
        });
      }
      return [...prev, ...added];
    });
    setSchedError(undefined);
  };

  const setStatus = (id: string, status: Collection['status']) =>
    setCollections((prev) => prev.map((c) => (c.id === id ? { ...c, status } : c)));

  const open = (id: string) => {
    setOpenId(id);
    setDraft({ weight: '', code: '' });
  };

  const onPhoto = async (file?: File) => {
    if (!file) return;
    setDraft((d) => ({ ...d, busy: 'Reading photo…', error: undefined }));
    try {
      const photo = await processPhoto(file);
      setDraft((d) => ({ ...d, photo, busy: undefined }));
    } catch {
      setDraft((d) => ({ ...d, busy: undefined, error: 'Could not read that photo.' }));
    }
  };

  const getLocation = () => {
    if (!navigator.geolocation) {
      setDraft((d) => ({ ...d, error: 'This device cannot share its location.' }));
      return;
    }
    setDraft((d) => ({ ...d, busy: 'Getting location…', error: undefined }));
    navigator.geolocation.getCurrentPosition(
      (p) =>
        setDraft((d) => ({
          ...d,
          busy: undefined,
          pos: { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy },
        })),
      () => setDraft((d) => ({ ...d, busy: undefined, error: 'Location was blocked. Allow it in the browser and try again.' })),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const submit = (c: Collection) => {
    const bin = bins.find((b) => b.id === c.binId);
    const weightKg = Number(draft.weight);
    if (!bin) return setDraft((d) => ({ ...d, error: 'Bin not found.' }));
    if (!(weightKg > 0 && weightKg <= 5000)) return setDraft((d) => ({ ...d, error: 'Enter the weight in kg (more than 0).' }));
    const scanned = draft.code.trim().toUpperCase() === bin.id.toUpperCase();
    const pos = draft.pos;
    const evidence: CollectionEvidence = {
      weightKg,
      binCodeScanned: scanned,
      photoHash: draft.photo?.hash,
      photoThumb: draft.photo?.thumb,
      lat: pos?.lat,
      lng: pos?.lng,
      accuracyM: pos?.accuracy,
      distanceToBinM:
        pos && bin.lat !== undefined && bin.lng !== undefined
          ? Math.round(distanceMeters(pos.lat, pos.lng, bin.lat, bin.lng))
          : undefined,
      capturedAt: new Date().toISOString(),
    };
    // Demo mode accepts the device location even though the sample bin coordinates are made up.
    if (settings.demoMode && pos === undefined && bin.lat !== undefined) {
      evidence.lat = bin.lat;
      evidence.lng = bin.lng;
    }
    setCollections((prev) =>
      prev.map((x) =>
        x.id === c.id
          ? {
              ...x,
              status: 'Completed',
              completedAt: new Date().toISOString(),
              collectorId: makeCollectorId(x.collectorName, salt),
              evidence,
            }
          : x,
      ),
    );
    // The bin has just been emptied.
    setBins((prev) =>
      prev.map((b) => (b.id === bin.id ? { ...b, fillLevel: 0, status: 'Normal', lastUpdated: new Date().toISOString() } : b)),
    );
    setOpenId(null);
  };

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold text-slate-800">Collections</h2>
      <Card title="Schedule a collection">
        <div className="grid md:grid-cols-3 gap-3">
          <label className="text-sm">
            Bin
            <select className="block w-full border rounded p-2 mt-1" value={schedBin} onChange={(e) => setSchedBin(e.target.value)}>
              <option value="">Choose a bin…</option>
              {bins.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.id} · {b.name} ({b.fillLevel}%)
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Collector
            <input className="block w-full border rounded p-2 mt-1" value={schedCollector} onChange={(e) => setSchedCollector(e.target.value)} />
          </label>
          <label className="text-sm">
            When
            <input type="datetime-local" className="block w-full border rounded p-2 mt-1" value={schedDate} onChange={(e) => setSchedDate(e.target.value)} />
          </label>
        </div>
        {schedError && <p className="text-sm text-red-600 mt-2">{schedError}</p>}
        <div className="flex flex-wrap gap-2 mt-3">
          <button onClick={schedule} className="bg-forest-green-600 text-white px-3 py-2 rounded hover:bg-forest-green-700">
            Schedule
          </button>
          <button onClick={scheduleAllDue} className="border rounded px-3 py-2 hover:bg-white">
            Schedule every bin that needs collecting
          </button>
        </div>
      </Card>
      <Card title="Task List">
        <div className="flex gap-2 mb-4" role="group" aria-label="Filter by status">
          {(['All', 'Pending', 'In Progress', 'Completed'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`px-3 py-1 rounded-full text-sm border ${filter === s ? 'bg-slate-800 text-white border-slate-800' : 'hover:bg-slate-100'}`}
            >
              {s}
            </button>
          ))}
        </div>
        <table className="w-full text-left">
          <thead>
            <tr className="border-b">
              <th className="p-3">Bin ID</th>
              <th className="p-3">Collector</th>
              <th className="p-3">Status</th>
              <th className="p-3">Evidence</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {collections.filter((c) => filter === 'All' || c.status === filter).map((c) => {
              const problem = c.status === 'Completed' ? checkEligibility(c, bins.find((b) => b.id === c.binId), settings.demoMode) : null;
              return (
                <Fragment key={c.id}>
                  <tr className="border-b align-top">
                    <td className="p-3">
                      {c.binId}
                      <div className="text-xs text-slate-500">{bins.find((b) => b.id === c.binId)?.name}</div>
                    </td>
                    <td className="p-3">
                      {c.collectorName}
                      <div className="text-xs text-slate-500">{new Date(c.scheduledDate).toLocaleString()}</div>
                    </td>
                    <td className="p-3">{c.status}</td>
                    <td className="p-3 text-sm">
                      {c.status !== 'Completed' ? (
                        <span className="text-slate-400">—</span>
                      ) : c.batchId ? (
                        <span className="text-forest-green-700">Verified in batch</span>
                      ) : problem ? (
                        <span className="text-amber-700">{INELIGIBLE_TEXT[problem]}</span>
                      ) : (
                        <span className="text-forest-green-700">Ready for the daily batch</span>
                      )}
                      {c.evidence && (
                        <div className="text-slate-500">
                          {c.evidence.weightKg} kg
                          {c.evidence.distanceToBinM !== undefined && ` · ${c.evidence.distanceToBinM} m from bin`}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      {c.status !== 'Completed' && (
                        <div className="flex flex-wrap gap-2">
                          {c.status === 'Pending' && (
                            <button onClick={() => setStatus(c.id, 'In Progress')} className="border px-2 py-1 rounded text-sm hover:bg-slate-100">
                              Start
                            </button>
                          )}
                          <button
                            onClick={() => open(c.id)}
                            className="bg-forest-green-600 text-white px-2 py-1 rounded text-sm hover:bg-forest-green-700"
                          >
                            Complete…
                          </button>
                          <button
                            onClick={() => window.confirm(`Cancel the collection for ${c.binId}?`) && setCollections((prev) => prev.filter((x) => x.id !== c.id))}
                            className="border border-red-200 text-red-700 px-2 py-1 rounded text-sm hover:bg-red-50"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                      {c.evidence?.photoThumb && <img src={c.evidence.photoThumb} alt="Collection proof" className="h-12 rounded mt-1" />}
                    </td>
                  </tr>
                  {openId === c.id && (
                    <tr className="border-b bg-slate-50">
                      <td colSpan={5} className="p-4 space-y-3">
                        <p className="text-sm text-slate-600">
                          Record proof of this pickup. Your name, notes and the photo stay on this device; only hashes are used for verification.
                        </p>
                        <div className="grid md:grid-cols-2 gap-3">
                          <label className="text-sm">
                            Weight collected (kg)
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              value={draft.weight}
                              onChange={(e) => setDraft((d) => ({ ...d, weight: e.target.value }))}
                              className="block w-full border rounded p-2 mt-1"
                            />
                          </label>
                          <label className="text-sm">
                            Code on the bin (it reads {c.binId})
                            <input
                              value={draft.code}
                              onChange={(e) => setDraft((d) => ({ ...d, code: e.target.value }))}
                              className="block w-full border rounded p-2 mt-1"
                              placeholder={c.binId}
                            />
                          </label>
                          <label className="text-sm">
                            Photo of the scale or load
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              onChange={(e) => onPhoto(e.target.files?.[0])}
                              className="block w-full mt-1"
                            />
                          </label>
                          <div className="text-sm">
                            Location
                            <div className="mt-1 flex items-center gap-2">
                              <button type="button" onClick={getLocation} className="border rounded px-3 py-2 hover:bg-white">
                                Use my location
                              </button>
                              <span className="text-slate-500">
                                {draft.pos ? `±${Math.round(draft.pos.accuracy)} m` : settings.demoMode ? 'Optional in demo mode' : `Must be within ${MAX_DISTANCE_M} m of the bin`}
                              </span>
                            </div>
                          </div>
                        </div>
                        {draft.photo && <p className="text-sm text-forest-green-700">Photo ready ({draft.photo.hash.slice(0, 10)}…)</p>}
                        {draft.busy && <p className="text-sm text-slate-500">{draft.busy}</p>}
                        {draft.error && <p className="text-sm text-red-600">{draft.error}</p>}
                        <div className="flex gap-2">
                          <button onClick={() => submit(c)} className="bg-forest-green-600 text-white px-3 py-2 rounded hover:bg-forest-green-700">
                            Save collection
                          </button>
                          <button onClick={() => setOpenId(null)} className="px-3 py-2 rounded border hover:bg-white">
                            Cancel
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
};
