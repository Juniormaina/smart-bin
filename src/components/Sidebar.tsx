import { LayoutDashboard, Trash2, FileWarning, Truck, BarChart3, Settings, ShieldCheck, SearchCheck } from 'lucide-react';
import { NavLink } from 'react-router-dom';

const navItems = [
  { name: 'Dashboard', icon: LayoutDashboard, path: '/' },
  { name: 'Bins', icon: Trash2, path: '/bins' },
  { name: 'Reports', icon: FileWarning, path: '/reports' },
  { name: 'Collections', icon: Truck, path: '/collections' },
  { name: 'Verification', icon: ShieldCheck, path: '/verification' },
  { name: 'Verify', icon: SearchCheck, path: '/verify' },
  { name: 'Impact', icon: BarChart3, path: '/impact' },
  { name: 'Settings', icon: Settings, path: '/settings' },
];

export const Sidebar = () => {
  return (
    <div className="w-64 bg-slate-900 text-slate-100 p-6 flex flex-col h-screen">
      <h1 className="text-2xl font-bold text-lime-400 mb-10">Smart Bin</h1>
      <nav className="flex-grow">
        {navItems.map((item) => (
          <NavLink
            key={item.name}
            to={item.path}
            className={({ isActive }) =>
              `flex items-center space-x-3 p-3 rounded-lg ${
                isActive ? 'bg-forest-green-700 text-white' : 'hover:bg-slate-800'
              }`
            }
          >
            <item.icon size={20} />
            <span>{item.name}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
};
