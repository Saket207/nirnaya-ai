import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, ROLES, ROLE_LABELS } from '../context/AuthContext';
import { Mascot } from '../ui/kit';

const NAV = [
  { to: '/dashboard', label: 'Overview', roles: [ROLES.HR_STAFF, ROLES.HR_ADMIN] },
  { to: '/teams', label: 'Teams', roles: [ROLES.HR_STAFF, ROLES.HR_ADMIN] },
  { to: '/onboarding', label: 'New joiners', roles: [ROLES.HR_STAFF, ROLES.HR_ADMIN] },
  { to: '/me', label: 'My space', roles: [ROLES.EMPLOYEE] },
  { to: '/policy', label: 'Policy helper', roles: [ROLES.EMPLOYEE, ROLES.HR_STAFF, ROLES.HR_ADMIN] },
  { to: '/admin/employees', label: 'Directory', roles: [ROLES.HR_ADMIN] },
  { to: '/admin/settings', label: 'Admin', roles: [ROLES.HR_ADMIN] },
  { to: '/model', label: 'How the model works', roles: [ROLES.EMPLOYEE, ROLES.HR_STAFF, ROLES.HR_ADMIN] },
];

export function Wordmark({ className = '' }) {
  return (
    <span className={`font-display text-[17px] font-bold lowercase tracking-tight ${className}`}>
      nirnaya<span className="text-lilac">.</span>
    </span>
  );
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const items = NAV.filter((n) => !user || n.roles.includes(user.role));

  const nav = (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {items.map((n, i) => (
        <NavLink key={n.to} to={n.to}
          className={({ isActive }) => `group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors ${isActive ? 'bg-lilac text-ink' : 'text-bone/80 hover:bg-plum-2 hover:text-bone'}`}>
          {({ isActive }) => (
            <>
              <span className={`num text-[11px] ${isActive ? 'text-ink/70' : 'text-haze'}`}>{String(i + 1).padStart(2, '0')}</span>
              <span className="text-[14px] font-medium">{n.label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="grain min-h-screen bg-night">
      {/* Phone header */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-plum-3 bg-night/95 px-4 py-3 lg:hidden">
        <Link to="/"><Wordmark /></Link>
        <button className="btn-ghost px-3 py-1.5" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="mobile-nav">Menu</button>
      </header>
      {open && <div id="mobile-nav" className="border-b border-plum-3 bg-plum p-3 lg:hidden">{nav}</div>}

      <div className="mx-auto flex max-w-[1480px]">
        <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col justify-between border-r border-plum-3 px-4 py-6 lg:flex">
          <div>
            <Link to="/" className="mb-8 block px-3"><Wordmark /></Link>
            {nav}
          </div>
          <div className="space-y-3">
            <div className="card relative overflow-hidden p-4">
              <Mascot size={56} className="absolute -right-2 -bottom-1" />
              <div className="label">Signed in as</div>
              <div className="mt-1 text-[14px] font-semibold">{user?.name}</div>
              <div className="text-[12px] text-haze">{ROLE_LABELS[user?.role]}</div>
              <div className="truncate pr-10 text-[11px] text-haze/80">{user?.email}</div>
            </div>
            <button className="btn-ghost w-full" onClick={() => { logout(); navigate('/login'); }}>Sign out</button>
            <p className="px-1 text-[11px] leading-snug text-haze">Sample company, sample people. No real employee data.</p>
          </div>
        </aside>
        <main id="main" className="min-w-0 flex-1 px-4 pb-16 pt-6 sm:px-8 lg:pt-10">{children}</main>
      </div>
    </div>
  );
}
