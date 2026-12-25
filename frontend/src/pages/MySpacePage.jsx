import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorText } from '../api/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Mascot, PolicyQuote, SectionTitle } from '../ui/kit';
import { Checklist } from './OnboardingPage';

const QUESTIONS = [
  { key: 'engagement', text: 'How happy are you with your job right now?' },
  { key: 'work_life_balance', text: 'How is the balance between work and the rest of your life?' },
  { key: 'environment', text: 'How do you feel about the place and people you work with?' },
  { key: 'involvement', text: 'How involved and interested do you feel in your work?' },
];
const SCALE = ['Not good', 'Could be better', 'Good', 'Very good'];

export default function MySpacePage() {
  const { user } = useAuth();
  const toast = useToast();
  const [last, setLast] = useState(undefined);
  const [answers, setAnswers] = useState({});
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [hasChecklist, setHasChecklist] = useState(false);
  const [moves, setMoves] = useState(null);

  useEffect(() => {
    api.myPulse().then((r) => setLast(r.last)).catch(() => setLast(null));
    api.myChecklist().then((c) => setHasChecklist(Boolean(c))).catch(() => {});
    if (user?.employee_id) api.matches(user.employee_id).then(setMoves).catch(() => {});
  }, [user]);

  const complete = QUESTIONS.every((q) => answers[q.key]);
  const submit = async (e) => {
    e.preventDefault();
    if (!complete) { toast.error('Please answer all four questions.'); return; }
    setBusy(true);
    try {
      await api.submitPulse({ ...answers, comment: comment.trim() || null });
      setSent(true);
      setLast({ at: new Date().toISOString(), ...answers });
      toast.success('Thanks. Your answers are saved.');
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <header className="flex items-center gap-5">
        <Mascot size={84} className="hidden sm:block" />
        <div>
          <div className="label">My space</div>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Hi {user?.name?.split(' ')[0]}</h1>
          <p className="mt-1 text-[14px] text-haze">A two-minute check-in, your first-90-days list, and roles inside the company that fit your skills.</p>
        </div>
      </header>

      <section className="card p-5">
        <SectionTitle index="01" title="Monthly pulse" action={last && <span className="chip">last answered {new Date(last.at).toLocaleDateString()}</span>}>
          Four questions, answered from 1 to 4. HR sees team averages only when at least 3 people in a team answered, never your single answers.
          Your answers do update the facts behind your own risk score, so HR can offer help earlier.
        </SectionTitle>
        {sent ? (
          <div className="flex items-center gap-4 rounded-xl border border-mint/40 bg-night p-5">
            <Mascot size={60} />
            <p className="text-[14px]">Thank you. If something is hard right now, you can also <Link className="text-lilac underline" to="/policy">check the policies</Link> or talk to your HR partner.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-5">
            {QUESTIONS.map((q, n) => (
              <fieldset key={q.key}>
                <legend className="text-[14px] font-semibold"><span className="num mr-2 text-haze">{n + 1}.</span>{q.text}</legend>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup">
                  {SCALE.map((label, i) => {
                    const v = i + 1;
                    const on = answers[q.key] === v;
                    return (
                      <button key={v} type="button" role="radio" aria-checked={on} onClick={() => setAnswers({ ...answers, [q.key]: v })}
                        className={`rounded-xl border-2 px-3 py-2.5 text-[13px] transition-colors ${on ? 'border-ink bg-lilac text-white shadow-print-sm' : 'border-plum-3 bg-night text-bone/85 hover:border-lilac'}`}>
                        <span className="num mr-1.5 text-[11px] opacity-70">{v}</span>{label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
            <label className="block">
              <span className="label">Anything else? (optional, shown to HR without your name, only in groups of 3+)</span>
              <textarea className="field mt-1.5" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} />
            </label>
            <button className="btn-primary" disabled={busy || !complete}>{busy ? 'Saving…' : 'Send answers'}</button>
          </form>
        )}
      </section>

      {hasChecklist && (
        <section className="card p-5">
          <SectionTitle index="02" title="My first 90 days">Tick things off as you go. Policy steps show their section.</SectionTitle>
          <Checklist mine />
        </section>
      )}

      {moves && (
        <section className="card p-5">
          <SectionTitle index={hasChecklist ? '03' : '02'} title="Roles inside the company for you">
            Open roles that use your skills. Talk to your manager or HR if one interests you.
          </SectionTitle>
          {moves.matches.length === 0 ? <p className="text-[13px] text-haze">No open role matches your skills right now.</p> : (
            <ul className="grid gap-3 md:grid-cols-2">
              {moves.matches.map((m) => (
                <li key={m.role.id} className="rounded-xl border border-plum-3 bg-night p-4">
                  <div className="font-semibold">{m.role.title}</div>
                  <div className="text-[12px] text-haze">{m.role.department} · {m.role.description}</div>
                  <div className="mt-2 flex flex-wrap gap-1">{m.matched.map((s) => <span key={s} className="chip border-mint/50 text-mint">✓ {s}</span>)}{m.missing.map((s) => <span key={s} className="chip">{s}</span>)}</div>
                </li>
              ))}
            </ul>
          )}
          {moves.policy && <PolicyQuote policy={moves.policy} />}
        </section>
      )}
    </div>
  );
}
