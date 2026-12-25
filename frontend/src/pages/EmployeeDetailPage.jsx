import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, BAND, errorText, FACTS, factsOf, pct } from '../api/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Band, Dial, DriverBars, ErrorBox, FactSlider, Loading, Modal, PolicyQuote, SampleTag, SectionTitle, Tabs, TrendChart } from '../ui/kit';

const GROUPS = ['Workload', 'Feelings', 'Career', 'Pay'];
const MOODS = { 1: 'Struggling', 2: 'Stretched', 3: 'Okay', 4: 'Good' };

export default function EmployeeDetailPage() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [emp, plan, actions, checkins, history, timeline, moves] = await Promise.all([
        api.getRisk(id), api.getPlan(id), api.actions(id), api.checkins(id), api.history(id), api.timeline(id),
        api.matches(id).catch(() => null),
      ]);
      setD({ emp, plan, actions, checkins, history, timeline, moves });
    } catch (e) {
      setError(errorText(e));
    }
  }, [id]);

  useEffect(() => { setD(null); load(); }, [load]);

  if (error) return <ErrorBox text={error} onRetry={load} />;
  if (!d) return <Loading text="Scoring" />;
  const { emp } = d;

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/dashboard" className="label hover:text-lilac">← Overview</Link>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{emp.name}</h1>
          <p className="mt-1 text-[14px] text-haze">{emp.role} · {emp.department} · {Math.round(emp.tenure_months / 12 * 10) / 10} years here</p>
          <div className="mt-3 flex flex-wrap gap-2">{(emp.skills || []).map((s) => <span key={typeof s === 'string' ? s : s.name} className="chip">{typeof s === 'string' ? s : s.name}</span>)}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/employees/${id}/report`} className="btn-ghost">One-page report</Link>
          {isAdmin && <ExitButton emp={emp} onDone={load} />}
        </div>
      </header>

      <section className="grid gap-6 lg:grid-cols-[300px_1fr]">
        <div className="card flex flex-col items-center p-6 text-center">
          <Dial score={emp.riskScore} level={emp.riskLevel} />
          <Band level={emp.riskLevel} />
          <p className="mt-4 text-[13px] leading-relaxed text-bone/85">
            {emp.timesAverage ? <><span className="num font-bold">{emp.timesAverage.toFixed(1)}x</span> the average of {pct(emp.baseline)} in the training data.</> : null}
          </p>
          {emp.protectiveFactors?.length > 0 && (
            <div className="mt-4 w-full text-left">
              <div className="label mb-1.5">Keeping them here</div>
              <ul className="space-y-1 text-[13px] text-mint">{emp.protectiveFactors.map((p) => <li key={p}>+ {p}</li>)}</ul>
            </div>
          )}
        </div>
        <div className="card p-5">
          <SectionTitle index="01" title="Why this score" action={<span className="flex gap-3 font-mono text-[11px]"><span className="text-coral">■ raises risk</span><span className="text-mint">■ lowers risk</span></span>}>
            Each bar is one fact's push on the score, in percentage points. They add up from the {pct(emp.baseline)} average to {pct(emp.riskScore)}.
          </SectionTitle>
          <DriverBars drivers={emp.drivers || []} />
          {emp.reasons?.length > 0 && (
            <ul className="mt-5 space-y-1.5 border-t border-plum-3 pt-4 text-[13px]">
              {emp.reasons.map((r) => <li key={r} className="flex gap-2"><span className="text-coral">●</span>{r}</li>)}
            </ul>
          )}
        </div>
      </section>

      <WhatIf emp={emp} canSave={isAdmin} onSaved={load} />

      <Plan id={id} plan={d.plan} actions={d.actions} onChange={load} />

      <section className="grid gap-6 xl:grid-cols-2">
        <Actions actions={d.actions} onChange={load} />
        <CheckIns id={id} checkins={d.checkins} onChange={load} />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <div className="card p-5">
          <SectionTitle index="06" title="Score over time" action={<SampleTag show={d.history.some((h) => h.source === 'sample')} />}>
            A new point is saved whenever the score changes. Hollow points are sample data.
          </SectionTitle>
          <TrendChart points={d.history.map((h) => ({ ...h, sample: h.source === 'sample' }))} label={`${emp.name}'s risk over time`} />
        </div>
        <Timeline items={d.timeline} />
      </section>

      {d.moves && <Moves moves={d.moves} />}
    </div>
  );
}

/* Live what-if: move any fact and the model re-scores in about 0.1 s. */
function WhatIf({ emp, canSave, onSaved }) {
  const toast = useToast();
  const start = useMemo(() => factsOf(emp), [emp]);
  const [facts, setFacts] = useState(start);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef();
  const changed = FACTS.filter((f) => facts[f.key] !== start[f.key]);

  useEffect(() => { setFacts(start); setResult(null); }, [start]);
  useEffect(() => {
    if (!changed.length) { setResult(null); return undefined; }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      api.simulate(facts).then(setResult).catch((e) => toast.error(errorText(e)));
    }, 180);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facts]);

  const save = async () => {
    setBusy(true);
    try {
      await api.updateEmployee(emp.id, Object.fromEntries(changed.map((f) => [f.key, facts[f.key]])));
      toast.success('Saved. The score and history are updated.');
      onSaved();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const now = result?.riskScore ?? emp.riskScore;
  const delta = now - emp.riskScore;
  return (
    <section className="card p-5">
      <SectionTitle index="02" title="What if?"
        action={changed.length > 0 && <button className="btn-ghost px-3 py-1.5" onClick={() => setFacts(start)}>Reset</button>}>
        Move a fact to see how the model's score would change. Nothing is saved{canSave ? ' unless you press Save' : ''}.
      </SectionTitle>
      <div className="grid gap-6 lg:grid-cols-[1fr_240px]">
        <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {GROUPS.map((g) => (
            <fieldset key={g} className="space-y-4">
              <legend className="label mb-3">{g}</legend>
              {FACTS.filter((f) => f.group === g).map((f) => (
                <FactSlider key={f.key} fact={f} value={facts[f.key]} changed={facts[f.key] !== start[f.key]}
                  onChange={(v) => setFacts((x) => ({ ...x, [f.key]: v }))} />
              ))}
            </fieldset>
          ))}
        </div>
        <div className="card-raised flex flex-col items-center justify-center gap-2 p-5 text-center lg:sticky lg:top-6 lg:self-start" aria-live="polite">
          <div className="label">{changed.length ? 'New score' : 'Current score'}</div>
          <div className="num text-5xl font-bold" style={{ color: BAND[result?.riskLevel || emp.riskLevel].color }}>{pct(now)}</div>
          {changed.length > 0 && (
            <div className={`num text-[14px] ${delta < 0 ? 'text-mint' : delta > 0 ? 'text-coral' : 'text-haze'}`}>
              {delta === 0 ? 'no change' : `${delta < 0 ? '−' : '+'}${Math.abs(Math.round(delta * 100))} points`}
            </div>
          )}
          <Band level={result?.riskLevel || emp.riskLevel} />
          {changed.length > 0 && <p className="text-[12px] text-haze">{changed.length} fact{changed.length > 1 ? 's' : ''} changed</p>}
          {canSave && changed.length > 0 && <button className="btn-primary mt-2" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save facts'}</button>}
        </div>
      </div>
    </section>
  );
}

function Plan({ id, plan, actions, onChange }) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const tracked = Object.fromEntries(actions.filter((a) => a.status === 'open').map((a) => [a.action_key, a]));
  const track = async (a) => {
    setBusy(a.id);
    try {
      await api.trackStep(id, a.id);
      toast.success(`Tracking: ${a.title}`);
      onChange();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy('');
    }
  };
  return (
    <section className="card p-5">
      <SectionTitle index="03" title="Retention plan">
        {plan.headline} Each step comes from this person's own reasons. The new score is the same model run again with that change.
      </SectionTitle>
      {plan.actions.length === 0 ? <p className="text-[13px] text-haze">No action needed now. Keep regular check-ins.</p> : (
        <>
          <ol className="grid gap-3 md:grid-cols-2">
            {plan.actions.map((a, i) => (
              <li key={a.id} className="rounded-xl border border-plum-3 bg-night p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="label">Step {i + 1} · {a.owner} · within {a.dueInDays} days</div>
                    <h3 className="mt-1 font-sans text-[15px] font-semibold">{a.title}</h3>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="num text-[13px] text-haze">{a.riskAfter == null ? 'no fact changes' : <>{pct(plan.riskNow)} → <span className="font-bold text-mint">{pct(a.riskAfter)}</span></>}</div>
                  </div>
                </div>
                <p className="mt-1.5 text-[13px] text-bone/80">{a.why}</p>
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[13px] text-haze">{a.steps.map((s) => <li key={s}>{s}</li>)}</ul>
                <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
                  <PolicyQuote policy={a.policy} />
                  {tracked[a.id]
                    ? <span className="chip border-mint/50 text-mint">tracking · due {tracked[a.id].due_on}</span>
                    : <button className="btn-mint px-3 py-1.5 text-[11px]" disabled={busy === a.id} onClick={() => track(a)}>Track</button>}
                </div>
              </li>
            ))}
          </ol>
          {plan.actions.length > 1 && (
            <p className="mt-4 text-[13px] text-haze">With all {plan.actions.length} steps, the model's risk would go from <span className="num text-bone">{pct(plan.riskNow)}</span> to <span className="num text-mint">{pct(plan.riskIfAllDone)}</span>. {plan.note}</p>
          )}
        </>
      )}
    </section>
  );
}

function Actions({ actions, onChange }) {
  const toast = useToast();
  const set = async (a, status) => {
    try {
      await api.updateAction(a.id, { status });
      toast.success(status === 'done' ? 'Marked done.' : `Marked ${status}.`);
      onChange();
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  return (
    <div className="card p-5">
      <SectionTitle index="04" title="Tracked actions">
        Marking a step done doesn't change the score by itself. The score moves when the facts change, from a pulse survey or an HR update.
      </SectionTitle>
      {actions.length === 0 ? <p className="text-[13px] text-haze">Nothing tracked yet. Press Track on a plan step.</p> : (
        <ul className="space-y-2.5">
          {actions.map((a) => (
            <li key={a.id} className="rounded-xl border border-plum-3 bg-night p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`font-semibold ${a.status !== 'open' ? 'text-haze line-through decoration-1' : ''}`}>{a.title}</span>
                <span className={`chip ${a.overdue ? 'border-coral/60 text-coral' : a.status === 'done' ? 'border-mint/50 text-mint' : ''}`}>
                  {a.overdue ? 'overdue' : a.status} · {a.due_on || 'no date'}
                </span>
              </div>
              <div className="mt-1 text-[12px] text-haze">{a.owner} · added by {a.created_by}{a.risk_expected != null && ` · model: ${pct(a.risk_before)} → ${pct(a.risk_expected)}`}</div>
              {a.note && <p className="mt-1.5 text-[13px] text-bone/80">{a.note}</p>}
              {a.status === 'open' && (
                <div className="mt-2.5 flex gap-2">
                  <button className="btn-mint px-3 py-1 text-[11px]" onClick={() => set(a, 'done')}>Done</button>
                  <button className="btn-ghost px-3 py-1 text-[11px]" onClick={() => set(a, 'skipped')}>Skip</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CheckIns({ id, checkins, onChange }) {
  const toast = useToast();
  const [note, setNote] = useState('');
  const [mood, setMood] = useState(3);
  const [busy, setBusy] = useState(false);
  const add = async (e) => {
    e.preventDefault();
    if (note.trim().length < 2) return;
    setBusy(true);
    try {
      await api.addCheckin(id, { note: note.trim(), mood });
      setNote('');
      toast.success('Check-in saved.');
      onChange();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card p-5">
      <SectionTitle index="05" title="1:1 check-ins">Short notes after each conversation. Only HR can see them.</SectionTitle>
      <form onSubmit={add} className="space-y-3">
        <textarea className="field min-h-[80px]" placeholder="What did you talk about? What was agreed?" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Check-in note" maxLength={4000} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1" role="radiogroup" aria-label="How did they seem?">
            {[1, 2, 3, 4].map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mood === m} onClick={() => setMood(m)}
                className={`rounded-full border px-3 py-1 font-mono text-[11px] ${mood === m ? 'border-lilac bg-lilac text-white' : 'border-plum-3 text-haze hover:text-bone'}`}>{MOODS[m]}</button>
            ))}
          </div>
          <button className="btn-primary px-4 py-2" disabled={busy || note.trim().length < 2}>Save note</button>
        </div>
      </form>
      <ul className="mt-4 space-y-3">
        {checkins.map((c) => (
          <li key={c.id} className="border-l-2 border-plum-3 pl-3">
            <div className="text-[12px] text-haze">{new Date(c.at).toLocaleDateString()} · {c.author}{c.mood ? ` · seemed ${MOODS[c.mood].toLowerCase()}` : ''}</div>
            <p className="text-[13px]">{c.note}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Timeline({ items }) {
  const [kind, setKind] = useState('all');
  const shown = items.filter((i) => kind === 'all' || i.kind === kind).slice(0, 14);
  return (
    <div className="card p-5">
      <SectionTitle index="07" title="Timeline" />
      <Tabs value={kind} onChange={setKind} tabs={[{ id: 'all', label: 'All' }, { id: 'score', label: 'Score' }, { id: 'pulse', label: 'Pulse' }, { id: 'check-in', label: 'Notes' }, { id: 'action', label: 'Actions' }]} />
      <ol className="mt-4 space-y-3">
        {shown.map((i, n) => (
          <li key={n} className="grid grid-cols-[70px_1fr] gap-3 text-[13px]">
            <span className="num pt-0.5 text-[11px] text-haze">{new Date(i.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
            <span>
              <span className="font-semibold">{i.title}</span>{i.sample && <span className="ml-2 font-mono text-[10px] text-amber">sample</span>}
              {i.detail && <span className="block text-haze">{i.detail}</span>}
            </span>
          </li>
        ))}
        {shown.length === 0 && <li className="text-[13px] text-haze">Nothing here yet.</li>}
      </ol>
    </div>
  );
}

function Moves({ moves }) {
  return (
    <section className="card p-5">
      <SectionTitle index="08" title="Internal moves">
        Open roles inside the company that use this person's skills. A move can keep someone who would otherwise leave.
      </SectionTitle>
      {moves.matches.length === 0 ? <p className="text-[13px] text-haze">No open role matches the skills on this profile.</p> : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {moves.matches.map((m) => (
            <li key={m.role.id} className="rounded-xl border border-plum-3 bg-night p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{m.role.title}</div>
                  <div className="text-[12px] text-haze">{m.role.department} · level {m.role.level}</div>
                </div>
                <span className="num text-[15px] font-bold text-lilac">{Math.round(m.score * 100)}%</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {m.matched.map((s) => <span key={s} className="chip border-mint/50 text-mint">✓ {s}</span>)}
                {m.missing.map((s) => <span key={s} className="chip">{s}</span>)}
              </div>
              {!m.eligibleByTenure && <p className="mt-2 text-[12px] text-amber">Under 9 months here: not yet eligible by policy.</p>}
            </li>
          ))}
        </ul>
      )}
      {moves.policy && <PolicyQuote policy={moves.policy} />}
      <p className="mt-2 text-[12px] text-haze">{moves.note}</p>
    </section>
  );
}

function ExitButton({ emp, onDone }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [reasons, setReasons] = useState([]);
  const [form, setForm] = useState({ left_on: new Date().toISOString().slice(0, 10), reason: '', note: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open && !reasons.length) api.exitReasons().then(setReasons).catch(() => {}); }, [open, reasons.length]);
  const save = async (e) => {
    e.preventDefault();
    if (!form.reason) { toast.error('Pick a reason.'); return; }
    setBusy(true);
    try {
      await api.recordExit(emp.id, form);
      toast.success(`${emp.name} is marked as left. Their record moves to the exit log.`);
      setOpen(false);
      navigate('/admin/employees?tab=exits');
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button className="btn-ghost hover:border-coral hover:text-coral" onClick={() => setOpen(true)}>Record exit</button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Record that ${emp.name} left`}>
        <form onSubmit={save} className="space-y-4">
          <p className="text-[13px] text-haze">Saves their last score ({pct(emp.riskScore)}, {emp.riskLevel}) so you can see later if the model saw it coming. Open actions close. You can undo this from the exit log.</p>
          <label className="block"><span className="label">Last day</span>
            <input type="date" className="field mt-1.5" value={form.left_on} onChange={(e) => setForm({ ...form, left_on: e.target.value })} required /></label>
          <label className="block"><span className="label">Main reason</span>
            <select className="field mt-1.5" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} required>
              <option value="">Choose…</option>
              {reasons.map((r) => <option key={r}>{r}</option>)}
            </select></label>
          <label className="block"><span className="label">Note (optional)</span>
            <textarea className="field mt-1.5" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={2000} /></label>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Record exit'}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
