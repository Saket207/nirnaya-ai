import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, errorText } from '../api/api';
import { ROLE_LABELS, ROLES, useAuth } from '../context/AuthContext';
import { BookOpen, ShieldCheck, TrendingUp } from 'lucide-react';
import { Wordmark } from '../components/Layout';

const ROLE_NOTE = {
  hr_admin: 'Everything: records, imports, exits, accounts, policy files',
  hr_staff: 'Risk, reasons, plans, check-ins and teams',
  employee: 'Pulse survey, first-90-days checklist, policy helper',
};

export default function LoginPage() {
  const { login, isAuthenticated, user, notice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [demo, setDemo] = useState([]);
  const [waking, setWaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const slow = setTimeout(() => setWaking(true), 3000);
    api.demoAccounts().then(setDemo).catch(() => setDemo([])).finally(() => {
      clearTimeout(slow);
      setWaking(false);
    });
    return () => clearTimeout(slow);
  }, []);

  const go = (u) => {
    const back = location.state?.from?.pathname;
    navigate(back && back !== '/login' ? back : u.role === ROLES.EMPLOYEE ? '/me' : '/dashboard', { replace: true });
  };

  useEffect(() => {
    if (isAuthenticated && user) go(user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e, creds) => {
    e?.preventDefault();
    const em = creds?.email ?? email;
    const pw = creds?.password ?? password;
    if (!em || !pw) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      go(await login(em.trim(), pw));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grain relative min-h-screen overflow-hidden bg-night">
      <div className="pointer-events-none absolute -right-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-lilac/10 blur-3xl" />
      <div className="relative mx-auto grid min-h-screen max-w-5xl items-center gap-10 px-5 py-10 md:grid-cols-[1fr_420px]">
        <div className="hidden md:block">
          <Link to="/"><Wordmark className="text-2xl" /></Link>
          <h1 className="mt-8 text-[42px] font-extrabold leading-[1.05] text-ink">
            Know who might leave.<br />Know <span className="text-lilac">why</span>.<br />Know what to do.
          </h1>
          <p className="mt-5 max-w-md text-[15px] text-haze">
            Sign in to see risk scores with their reasons, retention plans that quote your policies, and a first-90-days plan for every new joiner.
          </p>
          <ul className="mt-8 space-y-3">
            {[[TrendingUp, 'A risk score for each person, with the reasons behind it'], [ShieldCheck, 'Plans that quote your own policies, and a person always decides'], [BookOpen, 'A policy helper and a 90-day plan for every new joiner']].map(([Icon, t]) => (
              <li key={t} className="flex items-center gap-3 text-[14px] text-stone">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-lilac-soft text-lilac-deep"><Icon className="h-4 w-4" /></span>{t}
              </li>
            ))}
          </ul>
        </div>

        <div className="card-raised p-7">
          <div className="mb-6 md:hidden"><Wordmark /></div>
          <h2 className="text-xl font-bold text-ink">Sign in</h2>
          {waking && <p role="status" className="mt-3 rounded-lg border border-amber/50 bg-amber/10 px-3 py-2 text-[13px] text-amber">The free server is waking up. This can take about a minute.</p>}
          {notice && !error && <p role="status" className="mt-3 rounded-lg border border-amber/50 bg-amber/10 px-3 py-2 text-[13px] text-amber">{notice}</p>}
          <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
            <label className="block">
              <span className="label">Email</span>
              <input className="field mt-1.5" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="block">
              <span className="label">Password</span>
              <input className="field mt-1.5" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            {error && <p role="alert" className="text-[13px] text-coral">{error}</p>}
            <button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          </form>

          {demo.length > 0 && (
            <div className="mt-7 border-t border-plum-3 pt-5">
              <div className="label">Try a demo account</div>
              <p className="mt-1 text-[12px] text-haze">A sample company with sample people. One click signs you in.</p>
              <ul className="mt-3 space-y-2">
                {demo.map((d) => (
                  <li key={d.email}>
                    <button type="button" className="group flex w-full items-center justify-between gap-3 rounded-xl border border-plum-3 bg-night px-3.5 py-2.5 text-left transition-colors hover:border-lilac"
                      disabled={busy}
                      onClick={(e) => {
                        setEmail(d.email); setError('');
                        if (d.password) submit(e, { email: d.email, password: d.password });
                        else document.querySelector('input[type=password]')?.focus();
                      }}>
                      <span>
                        <span className="block text-[14px] font-semibold">{d.name} <span className="font-normal text-haze">· {ROLE_LABELS[d.role]}</span></span>
                        <span className="block text-[12px] text-haze">{ROLE_NOTE[d.role]}</span>
                      </span>
                      <span className="font-mono text-[11px] text-lilac opacity-60 transition-opacity group-hover:opacity-100">{d.password ? 'ENTER →' : 'USE →'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
