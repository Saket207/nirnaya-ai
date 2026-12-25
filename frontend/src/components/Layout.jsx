import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen, Cpu, LayoutDashboard, LogOut, Menu, Settings, Sparkles, User, UserCheck, UserCog, Users2, X,
} from 'lucide-react';
import { useAuth, ROLES, ROLE_LABELS } from '../context/AuthContext';

const HR = [ROLES.HR_STAFF, ROLES.HR_ADMIN];
const ALL = [ROLES.EMPLOYEE, ROLES.HR_STAFF, ROLES.HR_ADMIN];

// Grouped like a product sidebar: work first, then reference, then admin.
const GROUPS = [
  {
    title: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Risk overview', icon: LayoutDashboard, roles: HR },
      { to: '/teams', label: 'Teams', icon: Users2, roles: HR },
      { to: '/onboarding', label: 'New joiners', icon: UserCheck, roles: HR },
      { to: '/me', label: 'My space', icon: User, roles: [ROLES.EMPLOYEE] },
    ],
  },
  {
    title: 'Knowledge',
    items: [
      { to: '/policy', label: 'Policy helper', icon: BookOpen, roles: ALL },
      { to: '/model', label: 'How the model works', icon: Cpu, roles: ALL },
    ],
  },
  {
    title: 'Admin',
    items: [
      { to: '/admin/employees', label: 'Directory', icon: UserCog, roles: [ROLES.HR_ADMIN] },
      { to: '/admin/settings', label: 'Settings', icon: Settings, roles: [ROLES.HR_ADMIN] },
    ],
  },
];

const TITLES = {
  '/dashboard': 'Risk overview', '/teams': 'Teams', '/onboarding': 'New joiners', '/me': 'My space',
  '/policy': 'Policy helper', '/model': 'How the model works', '/admin/employees': 'Directory', '/admin/settings': 'Settings',
};

export function Wordmark({ className = '', small = false }) {
  return (
    <span className={`group/logo inline-flex items-center gap-2.5 ${className}`}>
      <span className={`flex items-center justify-center rounded-xl bg-ink text-lilac shadow-print-lilac transition-transform duration-300 ease-out group-hover/logo:-rotate-6 group-hover/logo:scale-105 ${small ? 'h-8 w-8' : 'h-9 w-9'}`}>
        <Sparkles className={`animate-twinkle transition-transform duration-500 group-hover/logo:rotate-90 ${small ? 'h-4 w-4' : 'h-[18px] w-[18px]'}`} aria-hidden="true" />
      </span>
      <span className="font-heading text-[18px] font-bold tracking-tight text-ink">
        Nirnaya<span className="text-lilac">.ai</span>
      </span>
    </span>
  );
}

function Nav({ role }) {
  return (
    <nav aria-label="Main" className="space-y-6">
      {GROUPS.map((g) => {
        const items = g.items.filter((i) => i.roles.includes(role));
        if (!items.length) return null;
        return (
          <div key={g.title}>
            <div className="label mb-2 px-3">{g.title}</div>
            <div className="space-y-0.5">
              {items.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to}
                  className={({ isActive }) => `group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors duration-150 ${
                    isActive ? 'bg-white text-ink shadow-soft ring-1 ring-plum-3' : 'text-stone hover:bg-sand hover:text-ink'}`}>
                  {({ isActive }) => (
                    <>
                      {isActive && <span className="absolute -left-4 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r bg-lilac" />}
                      <Icon className={`h-4 w-4 shrink-0 transition-colors ${isActive ? 'text-lilac' : 'text-haze group-hover:text-lilac'}`} aria-hidden="true" />
                      <span>{label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const title = TITLES[pathname] || (pathname.startsWith('/employees/') ? 'Employee' : '');
  const signOut = () => { logout(); navigate('/login'); };
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="grain min-h-screen bg-night">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-plum-3 bg-plum-2 lg:flex">
        <div className="flex h-16 items-center border-b border-plum-3 px-5">
          <Link to="/" aria-label="Nirnaya home"><Wordmark small /></Link>
          <span className="chip ml-auto border-lilac/30 bg-lilac-soft text-lilac-deep">v2.0</span>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-6"><Nav role={user?.role} /></div>
        <div className="border-t border-plum-3 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ink font-heading text-sm font-bold text-night">
              {user?.name?.charAt(0) || 'U'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-semibold text-ink">{user?.name}</div>
              <div className="truncate text-[11.5px] text-haze">{ROLE_LABELS[user?.role]}</div>
            </div>
            <button onClick={signOut} title="Sign out" aria-label="Sign out"
              className="rounded-lg p-2 text-haze transition-colors hover:bg-coral-soft hover:text-coral">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-3 text-[11px] leading-snug text-haze">Sample company and sample people. No real employee data.</p>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-plum-3 bg-night/90 px-4 backdrop-blur-md sm:px-8">
          <button className="rounded-lg p-2 text-ink hover:bg-sand lg:hidden" onClick={() => setOpen((o) => !o)}
            aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? 'Close menu' : 'Open menu'}>
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <Link to="/" className="lg:hidden"><Wordmark small /></Link>
          <div className="hidden min-w-0 lg:block">
            <div className="label">{today}</div>
            <div className="truncate font-heading text-[15px] font-bold text-ink">{title}</div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-plum-3 bg-white px-3 py-1 text-[11.5px] text-stone md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-mint" /> Sample data
            </span>
            <span className="hidden text-[12.5px] font-semibold text-ink sm:inline">{user?.name}</span>
          </div>
        </header>

        {open && (
          <div id="mobile-nav" className="border-b border-plum-3 bg-plum-2 px-4 py-5 lg:hidden">
            <Nav role={user?.role} />
            <button className="btn-ghost mt-5 w-full" onClick={signOut}><LogOut className="h-4 w-4" /> Sign out</button>
          </div>
        )}

        <main id="main" key={pathname} className="stagger mx-auto w-full max-w-7xl flex-1 px-4 pb-16 pt-6 sm:px-8 lg:pt-8">
          {children}
        </main>
      </div>
    </div>
  );
}
