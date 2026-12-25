import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, errorText, pct } from '../api/api';
import { Band, BarList, ErrorBox, Loading, SampleTag, SectionTitle, Stat, TrendChart } from '../ui/kit';

const PULSE_LABELS = { engagement: 'Engagement', work_life_balance: 'Work-life balance', environment: 'Work environment', involvement: 'Job involvement' };

export default function TeamViewPage() {
  const [params, setParams] = useSearchParams();
  const [overview, setOverview] = useState(null);
  const [team, setTeam] = useState(null);
  const [trend, setTrend] = useState(null);
  const [pulse, setPulse] = useState(null);
  const [error, setError] = useState('');
  const dept = params.get('dept') || '';

  useEffect(() => {
    Promise.all([api.getOverview(), api.pulseSummary()])
      .then(([o, p]) => {
        setOverview(o);
        setPulse(p);
        if (!params.get('dept') && o.departments[0]) setParams({ dept: o.departments[0].department }, { replace: true });
      })
      .catch((e) => setError(errorText(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(() => {
    if (!dept) return;
    setTeam(null);
    Promise.all([api.getTeam(dept), api.companyHistory(180, dept)])
      .then(([t, h]) => { setTeam(t); setTrend(h); })
      .catch((e) => setError(errorText(e)));
  }, [dept]);
  useEffect(load, [load]);

  if (error) return <ErrorBox text={error} onRetry={() => window.location.reload()} />;
  if (!overview) return <Loading text="Loading teams" />;
  const teamPulse = pulse?.departments.find((d) => d.department === dept);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="label">Teams</div>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{dept || 'Choose a team'}</h1>
        </div>
        <select className="field w-auto min-w-[240px]" value={dept} onChange={(e) => setParams({ dept: e.target.value })} aria-label="Team">
          {overview.departments.map((d) => <option key={d.department} value={d.department}>{d.department} · {pct(d.averageRisk)}</option>)}
        </select>
      </header>

      {!team ? <Loading /> : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="People" value={team.total_employees} />
            <Stat label="Average risk" value={pct(team.averageRisk)} />
            <Stat label="High" value={team.high_risk_count} tone="text-coral" />
            <Stat label="Medium" value={team.medium_risk_count} tone="text-amber" />
          </section>
          <p className="text-[15px]">{team.summary}</p>

          <section className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
            <div className="card p-5">
              <SectionTitle index="01" title="People, highest risk first" />
              <ul className="divide-y divide-plum-3/60">
                {team.people.map((p) => (
                  <li key={p.id}>
                    <Link to={`/employees/${p.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-lilac">
                      <span className="min-w-0">
                        <span className="block font-semibold">{p.name}</span>
                        <span className="block truncate text-[12px] text-haze">{p.mainReason || p.role}</span>
                      </span>
                      <Band level={p.riskLevel} score={p.riskScore} size="sm" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-6">
              <div className="card p-5">
                <SectionTitle index="02" title="Common reasons" />
                {team.common_risk_factors.length ? <BarList rows={team.common_risk_factors.map((f) => ({ key: f.factor, label: f.factor, value: f.count }))} format={(v) => `${v} ppl`} />
                  : <p className="text-[13px] text-haze">No one here is at risk.</p>}
              </div>
              <div className="card p-5">
                <SectionTitle index="03" title="Pulse survey" action={<SampleTag show={pulse?.sample} />}>
                  Average of each person's latest answer in the last 90 days, out of 4. Shown only when at least {pulse?.minGroup ?? 3} people answered, so nobody can be singled out.
                </SectionTitle>
                {teamPulse?.shown ? (
                  <>
                    <BarList rows={Object.entries(teamPulse.averages).map(([k, v]) => ({ key: k, label: PULSE_LABELS[k], value: v,
                      color: v < 2.5 ? '#C62828' : v < 3 ? '#B26A00' : '#2E7D32' }))} max={4} format={(v) => v.toFixed(1)} />
                    <p className="mt-2 text-[12px] text-haze">{teamPulse.answered} of {teamPulse.people} answered.</p>
                  </>
                ) : <p className="text-[13px] text-haze">{teamPulse ? `${teamPulse.answered} of ${teamPulse.people} answered. Results stay hidden until 3 people answer.` : 'No answers yet.'}</p>}
              </div>
            </div>
          </section>

          <section className="card p-5">
            <SectionTitle index="04" title={`${dept}: average risk over time`} action={<SampleTag show={trend?.sample} />} />
            <TrendChart points={trend?.points || []} valueKey="averageRisk" label={`${dept} average risk by week`} />
          </section>
        </>
      )}

      <TeamWhatIf departments={overview.departments.map((d) => d.department)} dept={dept} />
    </div>
  );
}

const LEVERS = [
  { key: 'overtime_cap', label: 'Cap overtime at', min: 0, max: 20, step: 1, unit: 'h / week', start: 4 },
  { key: 'min_work_life_balance', label: 'Lift work-life balance to at least', min: 1, max: 4, step: 1, unit: 'of 4', start: 3 },
  { key: 'min_engagement', label: 'Lift engagement to at least', min: 1, max: 4, step: 0.5, unit: 'of 4', start: 3 },
  { key: 'min_pay_ratio', label: 'Raise pay to at least', min: 0.8, max: 1.1, step: 0.01, unit: 'x level median', start: 0.95 },
  { key: 'max_business_travel', label: 'Limit travel to', min: 0, max: 2, step: 1, unit: '', start: 1, options: ['None', 'Some', 'Frequent'] },
  { key: 'promote_after_months', label: 'Promote anyone waiting over', min: 12, max: 60, step: 6, unit: 'months', start: 36 },
];

function TeamWhatIf({ departments, dept }) {
  const [scope, setScope] = useState(dept);
  const [on, setOn] = useState({ overtime_cap: true });
  const [vals, setVals] = useState(Object.fromEntries(LEVERS.map((l) => [l.key, l.start])));
  const [res, setRes] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => setScope(dept), [dept]);

  useEffect(() => {
    const body = { department: scope || null };
    LEVERS.forEach((l) => { if (on[l.key]) body[l.key] = vals[l.key]; });
    const t = setTimeout(() => {
      api.teamWhatIf(body).then((r) => { setRes(r); setError(''); }).catch((e) => setError(errorText(e)));
    }, 200);
    return () => clearTimeout(t);
  }, [scope, on, vals]);

  return (
    <section className="card p-5">
      <SectionTitle index="05" title="Team what-if">
        Try a team-wide change and see what the model says. Useful to choose which policy change would help most. The model counts 5 or more hours a week as overtime, so cap it at 4 or less to see a change. Nothing is saved.
      </SectionTitle>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <label className="block max-w-xs">
            <span className="label">Who</span>
            <select className="field mt-1.5" value={scope} onChange={(e) => setScope(e.target.value)}>
              <option value="">Whole company</option>
              {departments.map((d) => <option key={d}>{d}</option>)}
            </select>
          </label>
          {LEVERS.map((l) => (
            <div key={l.key} className={`grid items-center gap-3 rounded-xl border p-3 sm:grid-cols-[auto_1fr_auto] ${on[l.key] ? 'border-lilac/60 bg-night' : 'border-plum-3'}`}>
              <label className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" className="h-4 w-4 accent-[#D9684C]" checked={Boolean(on[l.key])} onChange={(e) => setOn({ ...on, [l.key]: e.target.checked })} />
                {l.label}
              </label>
              <input type="range" min={l.min} max={l.max} step={l.step} value={vals[l.key]} disabled={!on[l.key]}
                onChange={(e) => setVals({ ...vals, [l.key]: Number(e.target.value) })} className="accent-[#D9684C] disabled:opacity-40" aria-label={l.label} />
              <span className="num w-28 text-right text-[12px] text-haze">{l.options ? l.options[vals[l.key]] : `${vals[l.key]} ${l.unit}`}</span>
            </div>
          ))}
        </div>
        <div className="card-raised p-5 lg:sticky lg:top-6 lg:self-start" aria-live="polite">
          {error && <p className="text-[13px] text-coral">{error}</p>}
          {res && (
            <>
              <div className="label">{res.scope} · {res.people} people</div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-center">
                <div><div className="label">Average now</div><div className="num text-2xl font-bold">{pct(res.averageBefore)}</div></div>
                <div><div className="label">After</div><div className="num text-2xl font-bold text-mint">{pct(res.averageAfter)}</div></div>
                <div><div className="label">High now</div><div className="num text-xl text-coral">{res.highBefore}</div></div>
                <div><div className="label">High after</div><div className="num text-xl text-mint">{res.highAfter}</div></div>
              </div>
              {res.changed.length > 0 && (
                <ul className="mt-4 space-y-1 border-t border-plum-3 pt-3 text-[12px]">
                  {res.changed.slice(0, 6).map((c) => (
                    <li key={c.id} className="flex justify-between gap-2"><span className="truncate">{c.name}</span><span className="num shrink-0 text-haze">{pct(c.before)} → <span className="text-mint">{pct(c.after)}</span></span></li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[11px] text-haze">{res.note}</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
