import { Fragment, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSmartBinContext } from '../context/SmartBinContext';
import { Card } from '../components/Card';
import { api, errorText } from '../lib/api';
import { preparePhoto } from '../lib/verify/photo';
import { INELIGIBLE_TEXT, MAX_DISTANCE_M, checkEligibility } from '../lib/verify/record';
import type { Collection } from '../types';

interface Draft {
  weight: string;
  code: string;
  photo?: { base64: string; previewUrl: string };
  pos?: { lat: number; lng: number; accuracy: number };
  busy?: string;
  error?: string;
}

const emptyDraft: Draft = { weight: '', code: '' };

export const Collections = () => {
  const { collections, bins, user, settings, refresh } = useSmartBinContext();
  const isStaff = user?.role === 'supervisor' || user?.role === 'admin';
  const isCollector = user?.role === 'collector';

  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<'All' | Collection['status']>('All');
  const [notice, setNotice] = useState<string>();

  // Collector: completing a task.
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);

  // Staff: scheduling and reviewing.
  const [collectors, setCollectors] = useState<{ id: number; name: string }[]>([]);
  const [schedBin, setSchedBin] = useState(params.get('bin') ?? '');
  const [schedCollector, setSchedCollector] = useState('');
  const [schedDate, setSchedDate] = useState(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  });
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');

  useEffect(() => {
    if (!isStaff) return;
    api.get<{ collectors: { id: number; name: string }[] }>('/users/collectors').then((r) => setCollectors(r.collectors), () => undefined);
  }, [isStaff]);

  /** Runs a change, shows its error if it fails, and reloads the data either way. */
  const run = async (fn: () => Promise<unknown>): Promise<boolean> => {
    try {
      await fn();
      setNotice(undefined);
      return true;
    } catch (e) {
      setNotice(errorText(e));
      return false;
    } finally {
      await refresh();
    }
  };

  const hasOpenTask = (binId: string) => collections.some((c) => c.binId === binId && c.status !== 'Completed');
  const scheduledDate = () => new Date(schedDate).toISOString();

  const schedule = async () => {
    if (!schedBin) return setNotice('Choose a bin.');
    if (!schedCollector) return setNotice('Choose a collector.');
    if (Number.isNaN(new Date(schedDate).getTime())) return setNotice('Pick a date and time.');
    if (hasOpenTask(schedBin) && !window.confirm(`${schedBin} already has an open collection. Schedule another?`)) return;
    if (await run(() => api.post('/collections', { binId: schedBin, collectorUserId: Number(schedCollector), scheduledDate: scheduledDate() }))) {
      setSchedBin('');
      if (params.has('bin')) setParams({}, { replace: true });
    }
  };

  const scheduleAllDue = async () => {
    if (!schedCollector) return setNotice('Choose a collector first.');
    if (Number.isNaN(new Date(schedDate).getTime())) return setNotice('Pick a date and time.');
    await run(() => api.post('/collections/bulk', { collectorUserId: Number(schedCollector), scheduledDate: scheduledDate() }));
  };

  // ---- Collector: evidence form ----

  const open = (id: string) => {
    setOpenId(id);
    setDraft(emptyDraft);
  };

  const onPhoto = async (file?: File) => {
    if (!file) return;
    setDraft((d) => ({ ...d, busy: 'Preparing photo…', error: undefined }));
    try {
      const photo = await preparePhoto(file);
      setDraft((d) => ({ ...d, photo, busy: undefined }));
    } catch (e) {
      setDraft((d) => ({ ...d, busy: undefined, error: errorText(e) }));
    }
  };

  const getLocation = () => {
    if (!navigator.geolocation) return setDraft((d) => ({ ...d, error: 'This device cannot share its location.' }));
    setDraft((d) => ({ ...d, busy: 'Getting location…', error: undefined }));
    navigator.geolocation.getCurrentPosition(
      (p) => setDraft((d) => ({ ...d, busy: undefined, pos: { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy } })),
      () => setDraft((d) => ({ ...d, busy: undefined, error: 'Location was blocked. Allow it in the browser and try again.' })),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const submit = async (c: Collection) => {
    const weightKg = Number(draft.weight);
    if (!(weightKg > 0 && weightKg <= 5000)) return setDraft((d) => ({ ...d, error: 'Enter the weight in kg (more than 0).' }));
    if (!draft.code.trim()) return setDraft((d) => ({ ...d, error: 'Enter the code printed on the bin.' }));
    if (!draft.photo) return setDraft((d) => ({ ...d, error: 'Add a photo of the scale or load.' }));
    setDraft((d) => ({ ...d, busy: 'Saving…', error: undefined }));
    try {
      await api.post(`/collections/${c.id}/complete`, {
        weightKg,
        binCode: draft.code.trim(),
        photo: draft.photo.base64,
        location: draft.pos,
      });
    } catch (e) {
      return setDraft((d) => ({ ...d, busy: undefined, error: errorText(e) }));
    }
    setOpenId(null);
    setNotice(undefined);
    await refresh();
  };

  // ---- Supervisor: review ----

  const decide = async (c: Collection, decision: 'approve' | 'reject') => {
    if (decision === 'reject' && reviewNote.trim().length < 3) return setNotice('Say why it is rejected so the collector can fix it.');
    if (await run(() => api.post(`/collections/${c.id}/review`, { decision, note: reviewNote.trim() }))) {
      setReviewId(null);
      setReviewNote('');
    }
  };

  const visible = collections.filter((c) => filter === 'All' || c.status === filter);
  const input = 'block w-full border rounded p-2 mt-1';

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold text-slate-800">{isCollector ? 'My collections' : 'Collections'}</h2>
      {notice && <p role="alert" className="text-sm text-red-600">{notice}</p>}

      {isStaff && (
        <Card title="Schedule a collection">
          <div className="grid md:grid-cols-3 gap-3">
            <label className="text-sm">
              Bin
              <select className={input} value={schedBin} onChange={(e) => setSchedBin(e.target.value)}>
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
              <select className={input} value={schedCollector} onChange={(e) => setSchedCollector(e.target.value)}>
                <option value="">{collectors.length === 0 ? 'No collectors yet. Add one under Users.' : 'Choose a collector…'}</option>
                {collectors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              When
              <input type="datetime-local" className={input} value={schedDate} onChange={(e) => setSchedDate(e.target.value)} />
            </label>
          </div>
          <div className="flex flex-wrap gap-2 mt-3">
            <button onClick={() => void schedule()} className="bg-forest-green-600 text-white px-3 py-2 rounded hover:bg-forest-green-700">
              Schedule
            </button>
            <button onClick={() => void scheduleAllDue()} className="border rounded px-3 py-2 hover:bg-white">
              Schedule every bin that needs collecting
            </button>
          </div>
        </Card>
      )}

      <Card title={isCollector ? 'Your tasks' : 'Task List'}>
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
        {visible.length === 0 ? (
          <p className="text-slate-500">{isCollector ? 'Nothing assigned to you right now.' : 'No collections here.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b">
                  <th className="p-3">Bin</th>
                  {isStaff && <th className="p-3">Collector</th>}
                  <th className="p-3">Status</th>
                  <th className="p-3">Evidence</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((c) => {
                  const bin = bins.find((b) => b.id === c.binId);
                  const problem = c.status === 'Completed' ? checkEligibility(c, bin, settings.demoMode, true) : null;
                  const mine = c.collectorUserId === user?.id;
                  return (
                    <Fragment key={c.id}>
                      <tr className="border-b align-top">
                        <td className="p-3">
                          {c.binId}
                          <div className="text-xs text-slate-500">{bin?.name}</div>
                        </td>
                        {isStaff && (
                          <td className="p-3">
                            {c.collectorName}
                            <div className="text-xs text-slate-500">{new Date(c.scheduledDate).toLocaleString()}</div>
                          </td>
                        )}
                        <td className="p-3">
                          {c.status}
                          {isCollector && <div className="text-xs text-slate-500">{new Date(c.scheduledDate).toLocaleString()}</div>}
                        </td>
                        <td className="p-3 text-sm">
                          {c.status !== 'Completed' ? (
                            c.review?.status === 'Rejected' ? (
                              <span className="text-amber-700">Sent back{c.review.by ? ` by ${c.review.by}` : ''}: {c.review.note}</span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )
                          ) : c.batchId ? (
                            <span className="text-forest-green-700">Verified in batch</span>
                          ) : problem ? (
                            <span className="text-amber-700">{INELIGIBLE_TEXT[problem]}</span>
                          ) : (
                            <span className="text-forest-green-700">Approved, ready for the daily batch</span>
                          )}
                          {c.evidence && (
                            <div className="text-slate-500">
                              {c.evidence.weightKg} kg
                              {c.evidence.distanceToBinM !== undefined && ` · ${c.evidence.distanceToBinM} m from bin`}
                            </div>
                          )}
                          {c.review?.status === 'Approved' && c.review.by && <div className="text-xs text-slate-500">Approved by {c.review.by}</div>}
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-2">
                            {isCollector && mine && c.status === 'Pending' && (
                              <button onClick={() => void run(() => api.post(`/collections/${c.id}/start`))} className="border px-2 py-1 rounded text-sm hover:bg-slate-100">
                                Start
                              </button>
                            )}
                            {isCollector && mine && c.status !== 'Completed' && (
                              <button onClick={() => open(c.id)} className="bg-forest-green-600 text-white px-2 py-1 rounded text-sm hover:bg-forest-green-700">
                                Complete…
                              </button>
                            )}
                            {isStaff && c.status === 'Completed' && !c.batchId && (
                              <button
                                onClick={() => {
                                  setReviewId(reviewId === c.id ? null : c.id);
                                  setReviewNote('');
                                }}
                                className="bg-forest-green-600 text-white px-2 py-1 rounded text-sm hover:bg-forest-green-700"
                              >
                                {c.review?.status === 'Pending' ? 'Review…' : 'Change review…'}
                              </button>
                            )}
                            {isStaff && c.status !== 'Completed' && (
                              <button
                                onClick={() => window.confirm(`Cancel the collection for ${c.binId}?`) && void run(() => api.del(`/collections/${c.id}`))}
                                className="border border-red-200 text-red-700 px-2 py-1 rounded text-sm hover:bg-red-50"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {openId === c.id && (
                        <tr className="border-b bg-slate-50">
                          <td colSpan={isStaff ? 5 : 4} className="p-4 space-y-3">
                            <p className="text-sm text-slate-600">
                              Record proof of this pickup. A supervisor will look at your photo and weight before it counts toward verified impact.
                            </p>
                            <div className="grid md:grid-cols-2 gap-3">
                              <label className="text-sm">
                                Weight collected (kg)
                                <input type="number" min="0" step="0.1" value={draft.weight} onChange={(e) => setDraft((d) => ({ ...d, weight: e.target.value }))} className={input} />
                              </label>
                              <label className="text-sm">
                                Code on the bin (it reads {c.binId})
                                <input value={draft.code} onChange={(e) => setDraft((d) => ({ ...d, code: e.target.value }))} className={input} placeholder={c.binId} />
                              </label>
                              <label className="text-sm">
                                Photo of the scale or load
                                <input type="file" accept="image/*" capture="environment" onChange={(e) => void onPhoto(e.target.files?.[0])} className="block w-full mt-1" />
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
                            {draft.photo && <img src={draft.photo.previewUrl} alt="Your photo, ready to send" className="h-24 rounded" />}
                            {draft.busy && <p className="text-sm text-slate-500">{draft.busy}</p>}
                            {draft.error && <p role="alert" className="text-sm text-red-600">{draft.error}</p>}
                            <div className="flex gap-2">
                              <button onClick={() => void submit(c)} disabled={!!draft.busy} className="bg-forest-green-600 text-white px-3 py-2 rounded hover:bg-forest-green-700 disabled:opacity-50">
                                Save collection
                              </button>
                              <button onClick={() => setOpenId(null)} className="px-3 py-2 rounded border hover:bg-white">
                                Cancel
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}

                      {reviewId === c.id && c.evidence && (
                        <tr className="border-b bg-slate-50">
                          <td colSpan={5} className="p-4">
                            <div className="grid md:grid-cols-[auto_1fr] gap-4">
                              {c.hasPhoto ? (
                                <a href={`/api/collections/${c.id}/photo`} target="_blank" rel="noreferrer">
                                  <img src={`/api/collections/${c.id}/photo`} alt={`Proof photo for ${c.id}`} className="h-48 rounded border" />
                                </a>
                              ) : (
                                <p className="text-sm text-slate-500">No photo.</p>
                              )}
                              <div className="space-y-2 text-sm">
                                <ul className="space-y-1">
                                  <li>Weight: <b>{c.evidence.weightKg} kg</b></li>
                                  <li>Code on the bin matched: <b className={c.evidence.binCodeScanned ? 'text-forest-green-700' : 'text-red-600'}>{c.evidence.binCodeScanned ? 'Yes' : 'No'}</b></li>
                                  <li>
                                    Distance from the bin:{' '}
                                    <b className={c.evidence.distanceToBinM !== undefined && c.evidence.distanceToBinM <= MAX_DISTANCE_M ? 'text-forest-green-700' : 'text-amber-700'}>
                                      {c.evidence.distanceToBinM === undefined ? 'unknown' : `${c.evidence.distanceToBinM} m`}
                                    </b>
                                    {c.evidence.accuracyM !== undefined && ` (GPS ±${Math.round(c.evidence.accuracyM)} m)`}
                                  </li>
                                  <li>Collected by {c.collectorName} at {new Date(c.completedAt ?? c.evidence.capturedAt).toLocaleString()}</li>
                                </ul>
                                <label className="block">
                                  Note (required to reject)
                                  <input value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} className={input} maxLength={500} placeholder="e.g. Photo is blurry, please retake" />
                                </label>
                                <div className="flex gap-2">
                                  <button onClick={() => void decide(c, 'approve')} className="bg-forest-green-600 text-white px-3 py-2 rounded hover:bg-forest-green-700">
                                    Approve
                                  </button>
                                  <button onClick={() => void decide(c, 'reject')} className="border border-red-200 text-red-700 px-3 py-2 rounded hover:bg-red-50">
                                    Send back
                                  </button>
                                  <button onClick={() => setReviewId(null)} className="px-3 py-2 rounded border hover:bg-white">
                                    Close
                                  </button>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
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
