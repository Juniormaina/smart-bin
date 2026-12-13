import { LayoutDashboard, Trash2, FileWarning, Truck, BarChart3, Settings, ShieldCheck, SearchCheck, Users, UserCircle, LogOut, Megaphone } from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useSmartBinContext } from '../context/SmartBinContext';
import type { Role } from '../types';

const ALL: Role[] = ['collector', 'supervisor', 'admin'];
const STAFF: Role[] = ['supervisor', 'admin'];

const navItems = [
  { name: 'Dashboard', icon: LayoutDashboard, path: '/', roles: STAFF },
  { name: 'Bins', icon: Trash2, path: '/bins', roles: ALL },
  { name: 'Reports', icon: FileWarning, path: '/reports', roles: STAFF },
  { name: 'Collections', icon: Truck, path: '/collections', roles: ALL },
  { name: 'Verification', icon: ShieldCheck, path: '/verification', roles: STAFF },
  { name: 'Verify', icon: SearchCheck, path: '/verify', roles: ALL },
  { name: 'Impact', icon: BarChart3, path: '/impact', roles: STAFF },
  { name: 'Public report page', icon: Megaphone, path: '/report', roles: ALL },
  { name: 'Users', icon: Users, path: '/users', roles: ['admin'] as Role[] },
  { name: 'Settings', icon: Settings, path: '/settings', roles: ['admin'] as Role[] },
];

export const Sidebar = () => {
  const { user, logout } = useSmartBinContext();
  const navigate = useNavigate();
  const items = navItems.filter((i) => user && i.roles.includes(user.role));

  return (
    <div className="w-64 bg-slate-900 text-slate-100 p-6 flex flex-col h-screen shrink-0">
      <h1 className="text-2xl font-bold text-lime-400 mb-10">Smart Bin</h1>
      <nav className="flex-grow space-y-1 overflow-y-auto">
        {items.map((item) => (
          <NavLink
            key={item.name}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) => `flex items-center space-x-3 p-3 rounded-lg ${isActive ? 'bg-forest-green-700 text-white' : 'hover:bg-slate-800'}`}
          >
            <item.icon size={20} />
            <span>{item.name}</span>
          </NavLink>
        ))}
      </nav>
      {user && (
        <div className="border-t border-slate-700 pt-4 mt-4 text-sm">
          <NavLink to="/account" className={({ isActive }) => `flex items-center gap-2 p-2 rounded-lg ${isActive ? 'bg-slate-800' : 'hover:bg-slate-800'}`}>
            <UserCircle size={20} />
            <span className="truncate">
              {user.name}
              <span className="block text-xs text-slate-400 capitalize">{user.role}</span>
            </span>
          </NavLink>
          <button
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
            className="flex items-center gap-2 p-2 rounded-lg hover:bg-slate-800 w-full text-left mt-1"
          >
            <LogOut size={20} />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
};
