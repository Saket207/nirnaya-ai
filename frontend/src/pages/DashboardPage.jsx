import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, BAND, errorText, pct } from '../api/api';
import { useToast } from '../context/ToastContext';
import { Band, BarList, Empty, ErrorBox, Loading, SampleTag, SectionTitle, Stat, TrendChart } from '../ui/kit';

const BASE_RATE = 0.161;

export default function DashboardPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const [band, setBand] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [overview, people, trend, actions] = await Promise.all([
        api.getOverview(), api.getEmployees(), api.companyHistory(180), api.allActions(),
      ]);
      setData({ overview, people, trend, actions });
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => {
    if (!data) return [];
    const s = q.trim().toLowerCase();
    return [...data.people]
      .filter((p) => (!dept || p.department === dept) && (!band || p.riskLevel === band)
        && (!s || `${p.name} ${p.role} ${p.department}`.toLowerCase().includes(s)))
      .sort((a, b) => b.riskScore - a.riskScore);
  }, [data, q, dept, band]);

  if (error) return <ErrorBox text={error} onRetry={load} />;
  if (!data) return <Loading text="Loading the overview" />;

  const { overview: o, trend, actions } = data;
  const openByPerson = {};
  actions.actions.filter((a) => a.status === 'open').forEach((a) => { openByPerson[a.employee_id] = (openByPerson[a.employee_id] || 0) + 1; });
  const first = data.people.filter((p) => p.riskLevel === 'High').sort((a, b) => b.riskScore - a.riskScore).slice(0, 5);
  const last = trend.points[trend.points.length - 1];
  const prev = trend.points[Math.max(0, trend.points.length - 5)];
  const change = last && prev ? last.averageRisk - prev.averageRisk : 0;

  const exportCsv = async () => {
    try { await api.exportCsv(); } catch (e) { toast.error(errorText(e)); }
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="label">Overview · {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{o.high} {o.high === 1 ? 'person needs' : 'people need'} a conversation</h1>
          <p className="mt-1 text-[14px] text-haze">Scores come from a model trained on 1,470 past employees. Each one shows its reasons.</p>
        </div>
        <button className="btn-ghost" onClick={exportCsv}>Export CSV</button>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5" aria-label="Key numbers">
        <Stat label="People" value={o.people} note="currently employed" />
        <Stat label="High risk" value={o.high} tone="text-coral" note={`${pct(o.high / (o.people || 1))} of people`} />
        <Stat label="Medium risk" value={o.medium} tone="text-amber" note="watch and check in" />
        <Stat label="Average risk" value={pct(o.averageRisk)} note={`${(o.averageRisk / BASE_RATE).toFixed(1)}x the training average of 16%`} />
        <Stat label="Open actions" value={actions.open} tone={actions.overdue ? 'text-coral' : 'text-mint'} note={actions.overdue ? `${actions.overdue} overdue` : 'none overdue'} />
      </section>

      <section className="grid items-start gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
        <div className="card p-5">
          <SectionTitle index="01" title="Average risk, last 6 months"
            action={<SampleTag show={trend.sample} />}>
            {last ? <>Now {pct(last.averageRisk)}, {change > 0.005 ? <span className="text-coral">up {Math.round(change * 100)} points</span> : change < -0.005 ? <span className="text-mint">down {Math.round(-change * 100)} points</span> : 'about the same'} in the last month.</> : 'No history yet.'}
          </SectionTitle>
          <TrendChart points={trend.points} valueKey="averageRisk" label="Company average risk by week" />
        </div>
        <div className="card p-5">
          <SectionTitle index="03" title="Average risk by department">Click a team for its details.</SectionTitle>
          <BarList rows={o.departments.map((d) => ({ key: d.department, label: `${d.department} (${d.people})`, value: d.averageRisk,
            color: BAND[d.averageRisk >= 0.4 ? 'High' : d.averageRisk >= 0.2 ? 'Medium' : 'Low'].color }))}
            max={1} format={pct} onSelect={(r) => navigate(`/teams?dept=${encodeURIComponent(r.key)}`)} />
        </div>
        </div>

        <div className="card p-5">
          <SectionTitle index="02" title="Talk to first" action={<Link to="/teams" className="chip hover:border-lilac">All teams →</Link>}>
            Highest scores, with the main reason.
          </SectionTitle>
          {first.length === 0 ? <p className="text-[13px] text-haze">Nobody is at High risk.</p> : (
            <ol className="space-y-2">
              {first.map((p, i) => (
                <li key={p.id}>
                  <Link to={`/employees/${p.id}`} className="retro-card flex items-start gap-3 rounded-xl border border-plum-3 bg-plum-2 p-3">
                    <span className="num mt-0.5 text-[11px] text-haze">{String(i + 1).padStart(2, '0')}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold">{p.name}</span>
                        <Band level={p.riskLevel} score={p.riskScore} size="sm" />
                      </span>
                      <span className="block truncate text-[12px] text-haze">{p.role} · {p.department}</span>
                      <span className="mt-1 block text-[12px] text-bone/80">{p.reasons?.[0]}</span>
                      {openByPerson[p.id] ? <span className="chip mt-1.5 border-mint/40 text-mint">{openByPerson[p.id]} action{openByPerson[p.id] > 1 ? 's' : ''} open</span>
                        : <span className="chip mt-1.5 border-coral/40 text-coral">no action yet</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>

      <section>
        <div className="card p-5">
          <SectionTitle index="04" title="Most common reasons">Among people at Medium or High risk.</SectionTitle>
          <div className="grid gap-8 lg:grid-cols-2">
          {o.topReasons.length ? (
            <BarList rows={o.topReasons.map((r) => ({ key: r.reason, label: r.reason, value: r.count }))} format={(v) => `${v} ppl`} />
          ) : <p className="text-[13px] text-haze">No one is at risk.</p>}
          <div className="border-t border-plum-3 pt-4 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <div className="label mb-2">Open actions</div>
            {actions.actions.filter((a) => a.status === 'open').slice(0, 4).map((a) => (
              <Link key={a.id} to={`/employees/${a.employee_id}`} className="flex items-center justify-between gap-3 py-1.5 text-[13px] hover:text-lilac">
                <span className="truncate">{a.employee}: {a.title}</span>
                <span className={`num shrink-0 text-[11px] ${a.overdue ? 'text-coral' : 'text-haze'}`}>{a.overdue ? 'overdue' : `due ${a.due_on}`}</span>
              </Link>
            ))}
            {actions.open === 0 && <p className="text-[13px] text-haze">No open actions. Track a step from anyone's plan.</p>}
          </div>
          </div>
        </div>
      </section>

      <section className="card p-5">
        <SectionTitle index="05" title="Everyone" action={<span className="label">{rows.length} shown</span>} />
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
          <input className="field" placeholder="Search name, role or team" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search people" />
          <select className="field" value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department">
            <option value="">All departments</option>
            {o.departments.map((d) => <option key={d.department}>{d.department}</option>)}
          </select>
          <select className="field" value={band} onChange={(e) => setBand(e.target.value)} aria-label="Risk band">
            <option value="">All bands</option>
            {['High', 'Medium', 'Low'].map((b) => <option key={b}>{b}</option>)}
          </select>
        </div>
        {rows.length === 0 ? <Empty title="Nobody matches">Try a different search or filter.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-plum-3">
                  {['Name', 'Team', 'Risk', 'Main reason', ''].map((h) => <th key={h} className="label py-2 pr-3 font-normal">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className="cursor-pointer border-b border-plum-3/50 transition-colors hover:bg-plum-2" onClick={() => navigate(`/employees/${p.id}`)}>
                    <td className="py-2.5 pr-3"><div className="font-semibold">{p.name}</div><div className="text-[12px] text-haze">{p.role}</div></td>
                    <td className="py-2.5 pr-3 text-haze">{p.department}</td>
                    <td className="py-2.5 pr-3"><Band level={p.riskLevel} score={p.riskScore} size="sm" /></td>
                    <td className="max-w-[320px] truncate py-2.5 pr-3 text-bone/80">{p.riskLevel === 'Low' ? <span className="text-haze">No strong reason</span> : p.reasons?.[0]}</td>
                    <td className="py-2.5 text-right"><Link to={`/employees/${p.id}`} className="font-mono text-[11px] text-lilac" onClick={(e) => e.stopPropagation()}>OPEN →</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
