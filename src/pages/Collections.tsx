import { Fragment, useState } from 'react';
import { useSmartBinContext } from '../context/SmartBinContext';
import { Card } from '../components/Card';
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
  const { collections, setCollections, bins, settings, salt } = useSmartBinContext();
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>({ weight: '', code: '' });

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
    setOpenId(null);
  };

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold text-slate-800">Collections</h2>
      <Card title="Task List">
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
            {collections.map((c) => {
              const problem = c.status === 'Completed' ? checkEligibility(c, bins.find((b) => b.id === c.binId), settings.demoMode) : null;
              return (
                <Fragment key={c.id}>
                  <tr className="border-b align-top">
                    <td className="p-3">{c.binId}</td>
                    <td className="p-3">{c.collectorName}</td>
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
                        <button
                          onClick={() => open(c.id)}
                          className="bg-forest-green-600 text-white px-2 py-1 rounded text-sm hover:bg-forest-green-700"
                        >
                          Complete…
                        </button>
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
