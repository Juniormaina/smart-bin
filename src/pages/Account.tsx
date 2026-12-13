import { useState } from 'react';
import { Card } from '../components/Card';
import { useSmartBinContext } from '../context/SmartBinContext';
import { api, errorText } from '../lib/api';

export const Account = () => {
  const { user } = useSmartBinContext();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();

  const change = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/password', { current, next });
      setCurrent('');
      setNext('');
      setMsg({ ok: true, text: 'Password changed. Other devices have been signed out.' });
    } catch (err) {
      setMsg({ ok: false, text: errorText(err) });
    }
  };

  const input = 'block w-full border rounded p-2 mt-1';
  return (
    <div className="space-y-6 max-w-lg">
      <h2 className="text-3xl font-bold text-slate-800">Account</h2>
      <Card title="You">
        <p>{user?.name}</p>
        <p className="text-sm text-slate-500">{user?.email} · <span className="capitalize">{user?.role}</span></p>
      </Card>
      <Card title="Change password">
        <form onSubmit={change} className="space-y-3">
          <label className="text-sm block">
            Current password
            <input className={input} type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
          </label>
          <label className="text-sm block">
            New password (at least 10 characters)
            <input className={input} type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" minLength={10} required />
          </label>
          {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-forest-green-700' : 'text-red-600'}`}>{msg.text}</p>}
          <button className="bg-forest-green-600 text-white px-4 py-2 rounded hover:bg-forest-green-700">Change password</button>
        </form>
      </Card>
    </div>
  );
};
