import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import {
  LayoutDashboard, FilePlus2, BookOpenText, Receipt, Wallet, History, BarChart3, AlertCircle, Settings, Users, LogOut, ShoppingBag, Layers, Menu, X,
} from 'lucide-react';
import { cn } from '@project/components/lib/utils';
import { LOGO } from '../lib/ui';

const NAV = [
  { group: 'Admissions', items: [{ to: '/admissions', label: 'Students & Admissions', icon: Users }] },
  {
    group: 'Fee Management',
    items: [
      { to: '/', label: 'Fee Dashboard', icon: LayoutDashboard },
      { to: '/generate', label: 'Generate Fee Bills', icon: FilePlus2 },
      { to: '/ledger', label: 'Student Fee Ledger', icon: BookOpenText },
      { to: '/bills', label: 'All Fee Bills', icon: Receipt },
      { to: '/payments/new', label: 'Record Payments', icon: Wallet },
      { to: '/payments', label: 'Payment History', icon: History },
      { to: '/reports/collection', label: 'Monthly Collection Report', icon: BarChart3 },
      { to: '/reports/pending', label: 'Pending Fee Report', icon: AlertCircle },
      { to: '/settings', label: 'Fee Settings', icon: Settings },
      { to: '/external-fees', label: 'External Fees', icon: ShoppingBag },
      { to: '/combined-bill', label: 'Combined Fee Bill', icon: Layers },
    ],
  },
];

function Nav({ onNav }: { onNav: () => void }) {
  const { user, logout } = useAuth();
  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex items-center gap-3 border-b border-sidebar-border px-4 py-4">
        <img src={LOGO} alt="KGN" className="h-11 w-11 rounded-full bg-white object-contain p-0.5" />
        <div>
          <div className="text-sm font-extrabold tracking-wide text-white">KGN ACADEMY</div>
          <div className="text-[11px] text-sidebar-foreground/70">Admin Dashboard</div>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {NAV.map((g) => (
          <div key={g.group} className="mb-5">
            <div className="mb-1.5 px-2 text-[10px] font-bold uppercase tracking-widest text-sidebar-foreground/50">{g.group}</div>
            {g.items.map((i) => (
              <NavLink key={i.to} to={i.to} end onClick={onNav}
                className={({ isActive }) => cn('mb-0.5 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors',
                  isActive ? 'bg-sidebar-primary font-semibold text-white' : 'hover:bg-sidebar-accent hover:text-white')}>
                <i.icon className="h-4 w-4" />{i.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="border-t border-sidebar-border p-3">
        <div className="truncate px-2 pb-2 text-xs text-sidebar-foreground/70">{user?.email}</div>
        <button onClick={() => logout()} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-sidebar-accent hover:text-white">
          <LogOut className="h-4 w-4" />Sign out
        </button>
      </div>
    </div>
  );
}

export default function AdminLayout() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  return (
    <div className="print-layout flex min-h-screen">
      <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 lg:block"><Nav onNav={() => {}} /></aside>
      {open && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64"><Nav onNav={() => setOpen(false)} /></div>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-30 flex items-center gap-3 border-b bg-card px-4 py-3 lg:hidden">
          <button onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X /> : <Menu />}</button>
          <img src={LOGO} alt="KGN Academy" className="h-8 w-8 rounded-full bg-white object-contain p-0.5" />
          <span className="font-bold text-primary">KGN Academy</span>
        </header>
        <main key={loc.pathname} className="print-main mx-auto max-w-7xl p-4 sm:p-6 lg:p-8"><Outlet /></main>
      </div>
    </div>
  );
}
