import type { ReactElement, ReactNode } from 'react';
import { SmartBinProvider, useSmartBinContext } from './context/SmartBinContext';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Sidebar } from './components/Sidebar';
import { PublicBar } from './components/PublicBar';
import { Dashboard } from './pages/Dashboard';
import { Bins } from './pages/Bins';
import { Reports } from './pages/Reports';
import { Collections } from './pages/Collections';
import { Verification } from './pages/Verification';
import { Verify } from './pages/Verify';
import { Impact } from './pages/Impact';
import { Settings } from './pages/Settings';
import { Users } from './pages/Users';
import { Account } from './pages/Account';
import { Login } from './pages/Login';
import { PublicReport } from './pages/PublicReport';
import type { Role } from './types';

export const homeFor = (role: Role): string => (role === 'collector' ? '/collections' : '/');

/** Pages anyone can open. Signed-in staff get the sidebar; visitors get a simple top bar. */
const PublicPage = ({ children }: { children: ReactNode }) => {
  const { user } = useSmartBinContext();
  if (user) {
    return (
      <div className="flex h-screen bg-slate-50 text-slate-900">
        <Sidebar />
        <main className="flex-grow p-8 overflow-y-auto">{children}</main>
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <PublicBar />
      <main className="max-w-3xl mx-auto p-6">{children}</main>
    </div>
  );
};

const Private = ({ roles, children }: { roles?: Role[]; children: ReactElement }) => {
  const { user } = useSmartBinContext();
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return children;
};

function Routing() {
  const { user, ready } = useSmartBinContext();
  if (!ready) return <p className="p-8 text-slate-500">Loading…</p>;

  const staff: Role[] = ['supervisor', 'admin'];
  const page = (el: ReactElement, roles?: Role[]) => (
    <Private roles={roles}>
      <div className="flex h-screen bg-slate-50 text-slate-900">
        <Sidebar />
        <main className="flex-grow p-8 overflow-y-auto">{el}</main>
      </div>
    </Private>
  );

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to={homeFor(user.role)} replace /> : <Login />} />
      <Route path="/report" element={<PublicPage><PublicReport /></PublicPage>} />
      <Route path="/verify" element={<PublicPage><Verify /></PublicPage>} />
      <Route path="/" element={user && user.role === 'collector' ? <Navigate to="/collections" replace /> : page(<Dashboard />, staff)} />
      <Route path="/bins" element={page(<Bins />)} />
      <Route path="/reports" element={page(<Reports />, staff)} />
      <Route path="/collections" element={page(<Collections />)} />
      <Route path="/verification" element={page(<Verification />, staff)} />
      <Route path="/impact" element={page(<Impact />, staff)} />
      <Route path="/users" element={page(<Users />, ['admin'])} />
      <Route path="/settings" element={page(<Settings />, ['admin'])} />
      <Route path="/account" element={page(<Account />)} />
      <Route path="*" element={<Navigate to={user ? homeFor(user.role) : '/login'} replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <SmartBinProvider>
      <BrowserRouter>
        <Routing />
      </BrowserRouter>
    </SmartBinProvider>
  );
}
