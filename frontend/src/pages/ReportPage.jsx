import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errorText, pct } from '../api/api';
import { DriverBars, ErrorBox, Loading } from '../ui/kit';

/* One page for a manager meeting. Print it or save it as PDF from the browser. */
export default function ReportPage() {
  const { id } = useParams();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.getRisk(id), api.getPlan(id), api.actions(id), api.checkins(id)])
      .then(([emp, plan, actions, checkins]) => setD({ emp, plan, actions, checkins }))
      .catch((e) => setError(errorText(e)));
  }, [id]);

  if (error) return <div className="p-8"><ErrorBox text={error} /></div>;
  if (!d) return <Loading />;
  const { emp, plan, actions, checkins } = d;
  const open = actions.filter((a) => a.status === 'open');

  return (
    <div className="min-h-screen bg-night py-8">
      <div className="no-print mx-auto mb-4 flex max-w-[800px] justify-between px-4">
        <Link to={`/employees/${id}`} className="label hover:text-lilac">← Back</Link>
        <button className="btn-primary" onClick={() => window.print()}>Print or save as PDF</button>
      </div>
      <article className="print-page mx-auto max-w-[800px] rounded-2xl border border-plum-3 bg-plum p-8 text-[13px] leading-relaxed">
        <header className="flex items-start justify-between border-b border-plum-3 pb-4">
          <div>
            <div className="label">Retention brief · confidential</div>
            <h1 className="mt-1 text-2xl font-bold">{emp.name}</h1>
            <div className="text-haze">{emp.role} · {emp.department} · {Math.round(emp.tenure_months / 12 * 10) / 10} years here</div>
          </div>
          <div className="text-right">
            <div className="num text-3xl font-bold">{pct(emp.riskScore)}</div>
            <div className="font-mono text-[11px] uppercase">{emp.riskLevel} risk · {emp.timesAverage?.toFixed(1)}x average</div>
            <div className="text-[11px] text-haze">{new Date().toLocaleDateString()}</div>
          </div>
        </header>

        <section className="mt-5">
          <h2 className="font-sans text-[14px] font-bold">Why</h2>
          <ul className="mt-1 list-disc pl-5">{(emp.reasons || []).map((r) => <li key={r}>{r}</li>)}</ul>
          {emp.protectiveFactors?.length > 0 && <p className="mt-1 text-haze">Keeping them here: {emp.protectiveFactors.join('; ')}.</p>}
          <div className="mt-3"><DriverBars drivers={(emp.drivers || []).slice(0, 8)} /></div>
        </section>

        <section className="mt-5">
          <h2 className="font-sans text-[14px] font-bold">Plan</h2>
          <ol className="mt-1 list-decimal space-y-1.5 pl-5">
            {plan.actions.map((a) => (
              <li key={a.id}>
                <b>{a.title}</b> ({a.owner}, within {a.dueInDays} days). {a.why} {a.riskAfter == null ? '' : `Model: ${pct(plan.riskNow)} → ${pct(a.riskAfter)}.`}
                {a.policy && <span className="text-haze"> Policy: {a.policy.policyCode}.</span>}
              </li>
            ))}
          </ol>
          {plan.actions.length > 1 && <p className="mt-1 text-haze">All steps together: {pct(plan.riskNow)} → {pct(plan.riskIfAllDone)}.</p>}
        </section>

        {open.length > 0 && (
          <section className="mt-5">
            <h2 className="font-sans text-[14px] font-bold">Already agreed</h2>
            <ul className="mt-1 list-disc pl-5">{open.map((a) => <li key={a.id}>{a.title}: {a.owner}, due {a.due_on}{a.overdue ? ' (overdue)' : ''}</li>)}</ul>
          </section>
        )}

        {checkins[0] && (
          <section className="mt-5">
            <h2 className="font-sans text-[14px] font-bold">Last check-in</h2>
            <p className="mt-1">{new Date(checkins[0].at).toLocaleDateString()}, {checkins[0].author}: {checkins[0].note}</p>
          </section>
        )}

        <footer className="mt-6 border-t border-plum-3 pt-3 text-[11px] text-haze">
          The score is an estimate from a model trained on 1,470 past employees (cross-validated AUC 0.82). Use it to start a conversation, never as the only reason for a decision about a person.
        </footer>
      </article>
    </div>
  );
}
