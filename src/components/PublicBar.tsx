import { Link } from 'react-router-dom';

/** Top bar for visitors who are not signed in. */
export const PublicBar = () => (
  <header className="bg-slate-900 text-slate-100">
    <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between">
      <Link to="/report" className="text-xl font-bold text-lime-400">
        Smart Bin
      </Link>
      <nav className="flex gap-5 text-sm">
        <Link to="/report" className="hover:underline">Report a problem</Link>
        <Link to="/verify" className="hover:underline">Verify a batch</Link>
        <Link to="/login" className="hover:underline">Staff sign in</Link>
      </nav>
    </div>
  </header>
);
