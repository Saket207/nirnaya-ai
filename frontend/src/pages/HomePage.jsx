import React, { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, pct } from '../api/api';
import { useAuth } from '../context/AuthContext';
import { Wordmark } from '../components/Layout';
import { Band, Dial, DriverBars, Mascot, RetroGrid } from '../ui/kit';

const Scene = lazy(() => import('../three/Scene'));

/* If WebGL is missing, show the flat retro grid and the 2D mascot instead. */
class SceneGuard extends Component {
  constructor(p) { super(p); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) {
      return <div className="absolute inset-0 bg-night"><RetroGrid /><Mascot size={220} className="absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 animate-float" /></div>;
    }
    return this.props.children;
  }
}

const SECTIONS = ['Start', 'Why', 'Reasons', 'Plans', 'Policies', 'Joiners', 'Proof'];
// On wide screens the hero text sits left and the mascot stands right; on phones the mascot stays centred.
const heroSide = () => (window.matchMedia('(min-width: 1024px)').matches ? 1 : 0);

export default function HomePage() {
  const { user } = useAuth();
  const progress = useRef(0);
  const side = useRef(heroSide());
  const [active, setActive] = useState(0);
  const refs = useRef([]);

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      progress.current = max > 0 ? window.scrollY / max : 0;
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          const i = Number(e.target.dataset.index);
          setActive(i);
          side.current = i === 0 ? heroSide() : i % 2 ? 1 : -1; // the mascot stands opposite the text
        }
      });
    }, { threshold: 0.55 });
    refs.current.forEach((el) => el && io.observe(el));
    return () => { window.removeEventListener('scroll', onScroll); io.disconnect(); };
  }, []);

  const go = (i) => refs.current[i]?.scrollIntoView({ behavior: 'smooth' });
  const cta = user ? '/start' : '/login';
  const sec = (i) => ({ ref: (el) => { refs.current[i] = el; }, 'data-index': i });

  return (
    <div className="grain relative bg-night text-bone">
      <div className="fixed inset-0" aria-hidden="true">
        <SceneGuard>
          <Suspense fallback={<div className="absolute inset-0 bg-night"><RetroGrid /></div>}>
            <Scene progress={progress} side={side} />
          </Suspense>
        </SceneGuard>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(14,11,22,.55))]" />
      </div>

      {/* Top bar */}
      <header className="fixed inset-x-0 top-0 z-30 flex items-center justify-between px-5 py-4 sm:grid sm:grid-cols-3 sm:px-8">
        <nav className="hidden gap-5 font-mono text-[11px] uppercase tracking-widest text-bone/80 sm:flex" aria-label="Sections">
          <button onClick={() => go(2)} className="hover:text-lilac">How it works</button>
          <button onClick={() => go(6)} className="hover:text-lilac">Numbers</button>
        </nav>
        <Link to="/" className="sm:col-start-2 sm:justify-self-center"><Wordmark className="text-xl" /></Link>
        <Link to={cta} className="btn-primary justify-self-end whitespace-nowrap px-4 py-2 text-[11px]">{user ? 'Open app' : 'Open the demo'}</Link>
      </header>

      {/* Pager */}
      <div className="fixed bottom-5 left-5 z-30 hidden items-center gap-3 sm:flex sm:left-8">
        <span className="num text-[12px] text-bone/80">{String(active + 1).padStart(2, '0')} / {String(SECTIONS.length).padStart(2, '0')}</span>
        <div className="flex gap-1.5">
          {SECTIONS.map((s, i) => (
            <button key={s} onClick={() => go(i)} aria-label={`Go to ${s}`}
              className={`h-2 rounded-full border border-ink transition-all ${active === i ? 'w-6 bg-lilac' : 'w-2 bg-bone/40 hover:bg-bone/70'}`} />
          ))}
        </div>
      </div>
      <div className="fixed bottom-5 right-5 z-30 hidden font-mono text-[11px] uppercase tracking-widest text-bone/60 sm:right-8 md:block">{active < SECTIONS.length - 1 ? 'Scroll ↓' : 'Team Curious Coders'}</div>

      <main className="relative z-10">
        {/* 01 hero */}
        <section {...sec(0)} className="relative flex min-h-screen flex-col items-center justify-end px-5 pb-24 text-center sm:px-10 lg:items-start lg:pb-28 lg:text-left">
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-night via-night/85 to-transparent lg:hidden" />
          <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-[62%] bg-gradient-to-r from-night via-night/75 to-transparent lg:block" />
          <div className="relative chip mb-5 border-bone/30 bg-night/70 text-bone/85">Attrition risk · policy answers · onboarding</div>
          <h1 className="relative max-w-3xl font-display text-4xl font-bold leading-[1.02] sm:text-6xl lg:text-[60px]">
            Know who might leave.<br /><span className="text-lilac">Know why.</span><br />Know what to do.
          </h1>
          <p className="relative mt-5 max-w-xl text-[15px] text-bone/85">Every risk score comes with its reasons, a plan that quotes your own policies, and a first-90-days checklist for every new joiner.</p>
          <div className="relative mt-7 flex flex-wrap justify-center gap-3 lg:justify-start">
            <Link to={cta} className="btn-primary">{user ? 'Open app' : 'Try the demo'}</Link>
            <button className="btn-ghost bg-night/50" onClick={() => go(2)}>See it work</button>
          </div>
        </section>

        {/* 02 why */}
        <Panel sec={sec(1)} side="left" index="02" kicker="The problem">
          <h2 className="text-3xl font-bold leading-tight sm:text-4xl">People rarely quit out of nowhere.</h2>
          <p className="mt-4 text-[15px] text-bone/85">In the 1,470-person sample the model learned from, the signs were there before people left:</p>
          <ul className="mt-5 grid gap-3 sm:grid-cols-3">
            <Fact big="31%" text="left when they worked overtime, against 10% without it" />
            <Fact big="31%" text="left when work-life balance was rated 1 of 4" />
            <Fact big="26%" text="left at job level 1, against 5% at level 4" />
          </ul>
          <p className="mt-5 text-[13px] text-haze">HR teams usually see these one at a time, too late. Nirnaya reads 13 work facts together and points to the person and the reason.</p>
        </Panel>

        {/* 03 reasons: live */}
        <Panel sec={sec(2)} side="right" index="03" kicker="Live: the real model" wide>
          <LiveDemo />
        </Panel>

        {/* 04 plans */}
        <Panel sec={sec(3)} side="left" index="04" kicker="From reasons to action">
          <h2 className="text-3xl font-bold leading-tight sm:text-4xl">A plan, not just a number.</h2>
          <p className="mt-4 text-[15px] text-bone/85">Each step comes from the person's own reasons. The model runs again with the change, so you can see which step matters most, and every step quotes the policy that allows it. The real plan for the sample analyst above:</p>
          <ol className="mt-5 space-y-2.5">
            {[
              ['Bring overtime under 5 hours a week', 'Direct manager · 14 days', '61% → 16%', 'POL-OPS-002 (Section 4.1)'],
              ['Start a promotion review', 'Department head · 30 days', '61% → 41%', 'POL-HR-COC-2026-V4 (Section 2.1)'],
              ['Agree a workload and schedule plan', 'Direct manager · 21 days', '61% → 53%', 'POL-OPS-002 (Section 1.1)'],
            ].map(([t, w, r, p]) => (
              <li key={t} className="rounded-xl border-2 border-ink bg-plum-2 p-3.5 shadow-print-sm">
                <div className="flex justify-between gap-3"><span className="font-semibold">{t}</span><span className="num shrink-0 text-mint">{r}</span></div>
                <div className="mt-0.5 flex justify-between gap-3 text-[12px] text-haze"><span>{w}</span><span className="font-mono">{p}</span></div>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-[13px] text-haze">Then track each step: owner, due date, done or skipped, notes from 1:1s, and the score history to see if it worked.</p>
        </Panel>

        {/* 05 policies */}
        <Panel sec={sec(4)} side="right" index="05" kicker="Policy helper">
          <h2 className="text-3xl font-bold leading-tight sm:text-4xl">Answers that quote the rule.</h2>
          <p className="mt-4 text-[15px] text-bone/85">Employees ask in plain words. The helper finds the section and quotes it word for word. If the policy doesn't cover it, it says so.</p>
          <div className="mt-5 space-y-2">
            <div className="ml-auto w-fit rounded-2xl rounded-br-sm bg-lilac px-4 py-2 text-[14px] text-ink">Do I pay back course money if I resign?</div>
            <div className="rounded-2xl border-2 border-ink bg-plum-2 p-4 shadow-print-sm">
              <p className="text-[14px]">Retention Commitment: If an employee leaves the organization voluntarily within 6 months of receiving L&amp;D funding exceeding $800, 50% of the reimbursed sum is subject to clawback from the final settlement.</p>
              <div className="mt-2 flex flex-wrap gap-2"><span className="chip border-lilac/60 text-lilac">POL-FIN-EXP-2026-V1 (Section 2.2)</span><span className="chip border-mint/50 text-mint">high confidence</span></div>
            </div>
            <div className="ml-auto w-fit rounded-2xl rounded-br-sm bg-lilac px-4 py-2 text-[14px] text-ink">Can I bring my dog to the office?</div>
            <div className="w-fit rounded-2xl border border-plum-3 bg-night/80 px-4 py-2.5 text-[14px]">The company's policy files don't cover this question. Please ask your HR partner.</div>
          </div>
          <p className="mt-3 text-[12px] text-haze">Real answers from the helper. Upload your own policy files and it searches them at once.</p>
        </Panel>

        {/* 06 joiners */}
        <Panel sec={sec(5)} side="left" index="06" kicker="Onboarding">
          <h2 className="text-3xl font-bold leading-tight sm:text-4xl">Day one already has a plan.</h2>
          <p className="mt-4 text-[15px] text-bone/85">Paste or upload a resume. Nirnaya fills the profile with only what the text says, then makes a dated 30-60-90 day checklist, picks a buddy from the same team, and lists the policy dates that matter.</p>
          <div className="mt-5 grid gap-2 sm:grid-cols-3">
            {[['Day 1–30', 'Laptop and accounts · hybrid rules · Code of Conduct · first 1:1'], ['Day 31–60', 'Own real work · pick a course for the $1,200 budget'], ['Day 61–90', '90-day review · $600 home office claim after probation']].map(([h, t]) => (
              <div key={h} className="rounded-xl border-2 border-ink bg-plum-2 p-3 shadow-print-sm"><div className="label text-lilac">{h}</div><p className="mt-1 text-[13px]">{t}</p></div>
            ))}
          </div>
          <p className="mt-4 text-[13px] text-haze">Money steps wait until the policy allows them. The plan never promises an allowance before its date.</p>
        </Panel>

        {/* 07 proof */}
        <section {...sec(6)} className="flex min-h-screen items-center px-5 py-24 sm:px-10">
          <Proof cta={cta} />
        </section>

        <footer className="relative z-10 border-t border-plum-3 bg-night/90 px-6 py-6 text-center font-mono text-[11px] text-haze">
          © 2026 Nirnaya · Team Curious Coders · Sample company and sample people. No real employee data.
        </footer>
      </main>
    </div>
  );
}

function Panel({ sec, side, index, kicker, children, wide }) {
  return (
    <section {...sec} className={`flex min-h-screen items-center px-5 py-24 sm:px-10 ${side === 'right' ? 'justify-end' : 'justify-start'}`}>
      <div className={`card-raised w-full bg-plum p-6 sm:p-8 ${wide ? 'max-w-3xl' : 'max-w-xl'}`}>
        <div className="label mb-3"><span className="text-lilac">{index}</span> · {kicker}</div>
        {children}
      </div>
    </section>
  );
}

function Fact({ big, text }) {
  return (
    <li className="rounded-xl border-2 border-ink bg-plum-2 p-3.5 shadow-print-sm">
      <div className="num text-3xl font-bold text-coral">{big}</div>
      <div className="mt-1 text-[12px] leading-snug text-bone/80">{text}</div>
    </li>
  );
}

const DEMO = { tenure_months: 26, engagement_score: 2, time_since_promotion_months: 30, overtime_hours: 15, JobLevel: 1,
  WorkLifeBalance: 2, pay_ratio: 0.9, stock_option_level: 0, environment_satisfaction: 2, job_involvement: 3,
  business_travel: 1, num_companies_worked: 3, total_working_years: 5 };
const KNOBS = [
  { key: 'overtime_hours', label: 'Overtime', min: 0, max: 30, step: 1, show: (v) => `${v} h/week` },
  { key: 'WorkLifeBalance', label: 'Work-life balance', min: 1, max: 4, step: 1, show: (v) => `${v} of 4` },
  { key: 'engagement_score', label: 'Engagement', min: 1, max: 4, step: 0.5, show: (v) => `${v} of 4` },
  { key: 'stock_option_level', label: 'Stock options', min: 0, max: 3, step: 1, show: (v) => `level ${v}` },
  { key: 'pay_ratio', label: 'Pay vs. same level', min: 0.7, max: 1.3, step: 0.05, show: (v) => `${v >= 1 ? '+' : ''}${Math.round((v - 1) * 100)}%` },
];

function LiveDemo() {
  const [facts, setFacts] = useState(DEMO);
  const [res, setRes] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => api.simulate(facts).then((r) => { setRes(r); setFailed(false); }).catch(() => setFailed(true)), 150);
    return () => clearTimeout(t);
  }, [facts]);
  return (
    <div>
      <h2 className="text-3xl font-bold leading-tight sm:text-4xl">Every score shows its reasons.</h2>
      <p className="mt-3 text-[15px] text-bone/85">A sample analyst: two years in, no promotion for 2.5 years, 15 hours of overtime a week. Move the sliders. This calls the real model on the server.</p>
      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_250px]">
        <div className="space-y-4">
          {KNOBS.map((k) => (
            <label key={k.key} className="block">
              <span className="flex justify-between text-[13px]"><span>{k.label}</span><span className="num text-haze">{k.show(facts[k.key])}</span></span>
              <input type="range" min={k.min} max={k.max} step={k.step} value={facts[k.key]} onChange={(e) => setFacts({ ...facts, [k.key]: Number(e.target.value) })}
                className="mt-1 w-full accent-[#B9A5F5]" aria-label={k.label} />
            </label>
          ))}
          <button className="chip hover:border-lilac" onClick={() => setFacts(DEMO)}>Reset</button>
        </div>
        <div className="flex flex-col items-center" aria-live="polite">
          {failed ? <p className="text-[13px] text-haze">Start the API to see live scores.</p> : res && (
            <>
              <Dial score={res.riskScore} level={res.riskLevel} size={210} />
              <Band level={res.riskLevel} />
              <p className="mt-2 text-center text-[12px] text-haze">{res.timesAverage?.toFixed(1)}x the average of {pct(res.baseline)}</p>
            </>
          )}
        </div>
      </div>
      {res && !failed && (
        <div className="mt-6 border-t border-plum-3 pt-5">
          <div className="label mb-3">What pushes it (percentage points)</div>
          <DriverBars drivers={res.drivers.slice(0, 6)} />
        </div>
      )}
    </div>
  );
}

function Proof({ cta }) {
  const [card, setCard] = useState(null);
  useEffect(() => { api.getModelCard().then(setCard).catch(() => {}); }, []);
  const m = card?.metrics;
  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="card-raised bg-plum p-6 sm:p-10">
        <div className="label mb-3"><span className="text-lilac">07</span> · Honest numbers</div>
        <h2 className="text-3xl font-bold leading-tight sm:text-4xl">Measured on people the model never saw.</h2>
        {m ? (
          <div className="mt-6 grid gap-3 sm:grid-cols-4">
            {[[m.roc_auc.toFixed(2), 'ROC AUC, 5-fold cross-validation × 3'], [pct(m.high_band.precision), 'of people flagged High really left'],
              [pct(m.low_band.share_who_left), 'left from the Low band'], ['0', 'protected traits used: no age, gender or marital status']].map(([b, t]) => (
              <div key={t} className="rounded-xl border-2 border-ink bg-plum-2 p-4 shadow-print-sm"><div className="num text-3xl font-bold text-lilac">{b}</div><div className="mt-1 text-[12px] text-bone/80">{t}</div></div>
            ))}
          </div>
        ) : <p className="mt-4 text-[13px] text-haze">Start the API to load the model card.</p>}
        <div className="mt-8 grid gap-x-8 gap-y-2 text-[14px] sm:grid-cols-2 lg:grid-cols-3">
          {['Risk score with SHAP reasons', 'Live what-if for 13 facts', 'Retention plan with policy quotes', 'Action tracker and 1:1 notes',
            'Score history and trends', 'Team what-if', 'Confidential pulse survey', 'Policy helper with feedback loop',
            'Upload your own policy files', 'Resume reader and 30-60-90 plan', 'Buddy and checklist for joiners', 'Internal moves by skills',
            'Exit log: did the model see it?', 'Fairness report', 'CSV import and export', 'Roles, sign-in and audit log'].map((f) => (
            <div key={f} className="flex gap-2 border-b border-plum-3/60 py-1.5"><span className="text-mint">✓</span>{f}</div>
          ))}
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Link to={cta} className="btn-primary">Try the demo</Link>
          <span className="text-[13px] text-haze">Sample company · three demo accounts · nothing to install</span>
        </div>
      </div>
    </div>
  );
}
