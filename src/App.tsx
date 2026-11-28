import { SmartBinProvider } from './context/SmartBinContext';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './pages/Dashboard';
import { Bins } from './pages/Bins';
import { Reports } from './pages/Reports';
import { Collections } from './pages/Collections';
import { Verification } from './pages/Verification';
import { Verify } from './pages/Verify';
import { Impact } from './pages/Impact';
import { Settings } from './pages/Settings';

export default function App() {
  return (
    <SmartBinProvider>
      <BrowserRouter>
        <div className="flex h-screen bg-slate-50 text-slate-900">
          <Sidebar />
          <main className="flex-grow p-8 overflow-y-auto">
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/bins" element={<Bins />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/collections" element={<Collections />} />
              <Route path="/verification" element={<Verification />} />
              <Route path="/verify" element={<Verify />} />
              <Route path="/impact" element={<Impact />} />
              <Route path="/settings" element={<Settings />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </SmartBinProvider>
  );
}
