import { useCallback, useEffect, useState } from 'react';
import { Card } from '../components/Card';
import { useSmartBinContext } from '../context/SmartBinContext';
import { api, errorText } from '../lib/api';
import type { Role, User } from '../types';

const ROLES: Role[] = ['collector', 'supervisor', 'admin'];

export const Users = () => {
  const { user: me } = useSmartBinContext();
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', email: '', role: 'collector' as Role, password: '' });
  const [resetFor, setResetFor] = useState<number | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const load = useCallback(async () => {
    try {
      setUsers((await api.get<{ users: User[] }>('/users')).users);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    setError('');
    try {
      await fn();
      await load();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await api.post('/users', form);
      setForm({ name: '', email: '', role: 'collector', password: '' });
    });
  };

  const input = 'block w-full border rounded p-2 mt-1';
  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold text-slate-800">Users</h2>
      <p className="text-slate-600 max-w-3xl">
        Collectors complete pickups. Supervisors schedule work, review evidence and seal batches. Administrators also manage bins, users and settings. A role change or deactivation signs that person out straight away.
      </p>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <Card title="Add a user">
        <form onSubmit={create} className="grid md:grid-cols-4 gap-3 items-end">
          <label className="text-sm">
            Name
            <input className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </label>
          <label className="text-sm">
            Email
            <input className={input} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </label>
          <label className="text-sm">
            Role
            <select className={input} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              {ROLES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Temporary password
            <input className={input} type="password" minLength={10} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" required />
          </label>
          <button className="bg-forest-green-600 text-white px-3 py-2 rounded hover:bg-forest-green-700 md:col-span-4 md:w-40">Add user</button>
        </form>
      </Card>

      <Card title={`People (${users.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b">
                <th className="p-3">Name</th>
                <th className="p-3">Role</th>
                <th className="p-3">Status</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const self = u.id === me?.id;
                return (
                  <tr key={u.id} className={`border-b align-top ${u.active ? '' : 'text-slate-400'}`}>
                    <td className="p-3">
                      {u.name} {self && <span className="text-xs text-slate-500">(you)</span>}
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="p-3">
                      <select
                        value={u.role}
                        disabled={self}
                        aria-label={`Role of ${u.name}`}
                        onChange={(e) => void run(() => api.patch(`/users/${u.id}`, { role: e.target.value }))}
                        className="border rounded p-1 text-sm disabled:opacity-60"
                      >
                        {ROLES.map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3">{u.active ? 'Active' : 'Deactivated'}</td>
                    <td className="p-3 space-x-2 whitespace-nowrap">
                      {!self && (
                        <button onClick={() => void run(() => api.patch(`/users/${u.id}`, { active: !u.active }))} className="border rounded px-2 py-1 text-sm hover:bg-slate-50">
                          {u.active ? 'Deactivate' : 'Reactivate'}
                        </button>
                      )}
                      <button onClick={() => { setResetFor(resetFor === u.id ? null : u.id); setNewPassword(''); }} className="border rounded px-2 py-1 text-sm hover:bg-slate-50">
                        Reset password
                      </button>
                      {resetFor === u.id && (
                        <form
                          className="mt-2 flex gap-2"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void run(async () => {
                              await api.patch(`/users/${u.id}`, { password: newPassword });
                              setResetFor(null);
                            });
                          }}
                        >
                          <input type="password" minLength={10} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password" aria-label={`New password for ${u.name}`} className="border rounded p-1 text-sm" required />
                          <button className="bg-forest-green-600 text-white rounded px-2 py-1 text-sm">Save</button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
