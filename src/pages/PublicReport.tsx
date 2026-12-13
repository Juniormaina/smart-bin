import { useEffect, useState } from 'react';
import { Card } from '../components/Card';
import { api, errorText } from '../lib/api';

interface PublicBin {
  id: string;
  name: string;
  location: string;
  county: string;
}

const TYPES = ['Overflowing', 'Illegal Dumping', 'Damaged', 'Other'] as const;

/** Open to everyone. No account, no personal details asked for. */
export const PublicReport = () => {
  const [bins, setBins] = useState<PublicBin[] | null>(null);
  const [binId, setBinId] = useState('');
  const [category, setCategory] = useState<(typeof TYPES)[number]>('Overflowing');
  const [description, setDescription] = useState('');
  const [website, setWebsite] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get<{ bins: PublicBin[] }>('/public/bins').then((r) => setBins(r.bins), (e) => setError(errorText(e)));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post('/public/reports', { binId, category, description, website });
      setDone(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Card title="Thank you">
        <p className="text-slate-700">Your report has been sent to the collection team.</p>
        <button
          onClick={() => {
            setDone(false);
            setDescription('');
            setBinId('');
          }}
          className="mt-4 border rounded px-3 py-2 hover:bg-slate-50"
        >
          Report another problem
        </button>
      </Card>
    );
  }

  const input = 'block w-full border rounded p-2 mt-1';
  return (
    <div className="space-y-4">
      <h2 className="text-3xl font-bold text-slate-800">Report a bin problem</h2>
      <p className="text-slate-600">Tell us about a bin that is full, damaged, or has rubbish dumped around it. You do not need an account, and we do not ask for your name or number.</p>
      <Card title="What is wrong?">
        <form onSubmit={submit} className="space-y-3">
          <label className="text-sm block">
            Which bin?
            <select className={input} value={binId} onChange={(e) => setBinId(e.target.value)} required>
              <option value="">{bins === null ? 'Loading…' : 'Choose a bin…'}</option>
              {bins?.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}, {b.location} ({b.id})
                </option>
              ))}
            </select>
            <span className="text-xs text-slate-500">The code is printed on the bin.</span>
          </label>
          <fieldset>
            <legend className="text-sm">Problem</legend>
            <div className="flex flex-wrap gap-4 mt-1">
              {TYPES.map((t) => (
                <label key={t} className="text-sm flex items-center gap-1">
                  <input type="radio" name="category" checked={category === t} onChange={() => setCategory(t)} />
                  {t}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="text-sm block">
            Details {category === 'Other' ? '' : '(optional)'}
            <textarea className={input} rows={3} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} required={category === 'Other'} />
          </label>
          {/* Hidden from people. Automated form fillers tend to fill it in, and those reports are discarded. */}
          <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px' }}>
            <label>
              Website
              <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </label>
          </div>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button disabled={busy || !binId} className="bg-forest-green-600 text-white px-4 py-2 rounded hover:bg-forest-green-700 disabled:opacity-50">
            {busy ? 'Sending…' : 'Send report'}
          </button>
        </form>
      </Card>
    </div>
  );
};
