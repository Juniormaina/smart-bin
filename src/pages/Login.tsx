import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../components/Card';
import { PublicBar } from '../components/PublicBar';
import { useSmartBinContext } from '../context/SmartBinContext';
import { api, errorText } from '../lib/api';

export const Login = () => {
  const { reload } = useSmartBinContext();
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sample, setSample] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get<{ needsSetup: boolean }>('/auth/status').then((s) => setNeedsSetup(s.needsSetup), () => setNeedsSetup(false));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (needsSetup) await api.post('/auth/setup', { name, email, password, loadSampleData: sample });
      else await api.post('/auth/login', { email, password });
      await reload();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const input = 'block w-full border rounded p-2 mt-1';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <PublicBar />
      <main className="max-w-md mx-auto p-6">
        <Card title={needsSetup ? 'Set up Smart Bin' : 'Staff sign in'}>
          {needsSetup === null ? (
            <p className="text-slate-500">Loading…</p>
          ) : (
            <form onSubmit={submit} className="space-y-3">
              {needsSetup && (
                <>
                  <p className="text-sm text-slate-600">This server has no users yet. Create the administrator account. You can add supervisors and collectors afterwards.</p>
                  <label className="text-sm block">
                    Your name
                    <input className={input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
                  </label>
                </>
              )}
              <label className="text-sm block">
                Email
                <input className={input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
              </label>
              <label className="text-sm block">
                Password
                <input
                  className={input}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  minLength={needsSetup ? 10 : undefined}
                  required
                />
                {needsSetup && <span className="text-xs text-slate-500">At least 10 characters.</span>}
              </label>
              {needsSetup && (
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" checked={sample} onChange={(e) => setSample(e.target.checked)} className="mt-1" />
                  <span>
                    Load four sample bins and turn on demo mode
                    <span className="block text-xs text-slate-500">Demo mode skips the check that a collector is standing near the bin. Turn it off in Settings for real use.</span>
                  </span>
                </label>
              )}
              {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
              <button disabled={busy} className="bg-forest-green-600 text-white px-4 py-2 rounded hover:bg-forest-green-700 disabled:opacity-50 w-full">
                {busy ? 'Please wait…' : needsSetup ? 'Create administrator' : 'Sign in'}
              </button>
            </form>
          )}
        </Card>
        <p className="text-sm text-slate-600 mt-4 text-center">
          Not staff? <Link to="/report" className="underline">Report a bin problem</Link> without an account.
        </p>
      </main>
    </div>
  );
};
