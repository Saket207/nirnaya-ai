import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorText } from '../api/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Mascot, SectionTitle } from '../ui/kit';

const SUGGESTIONS = [
  'How many days can I work from home?',
  'Can I carry unused leave into next year?',
  'Do I need a doctor\u2019s note for 2 sick days?',
  'How much paternity leave do I get?',
  'What is the hotel limit in Bengaluru?',
  'Do I pay back course money if I resign?',
  'Can I take a second job?',
  'Who approves a $3,000 expense?',
];

export default function PolicyQAPage() {
  const { isHR, isAdmin } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [docs, setDocs] = useState([]);
  const [status, setStatus] = useState(null);
  const [gaps, setGaps] = useState(null);
  const end = useRef(null);

  useEffect(() => {
    api.policyDocuments().then(setDocs).catch(() => {});
    api.policyStatus().then(setStatus).catch(() => {});
    if (isHR) api.policyGaps().then(setGaps).catch(() => {});
  }, [isHR]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [items.length]);

  const ask = async (question) => {
    const text = (question ?? q).trim();
    if (!text || busy) return;
    setQ('');
    setBusy(true);
    const key = Date.now();
    setItems((x) => [...x, { key, question: text, answer: null }]);
    try {
      const answer = await api.askPolicy(text);
      setItems((x) => x.map((i) => (i.key === key ? { ...i, answer } : i)));
    } catch (e) {
      setItems((x) => x.map((i) => (i.key === key ? { ...i, error: errorText(e) } : i)));
    } finally {
      setBusy(false);
    }
  };

  const vote = async (item, helpful) => {
    setItems((x) => x.map((i) => (i.key === item.key ? { ...i, voted: helpful } : i)));
    try {
      await api.policyFeedback({ question: item.question, answered_with: item.answer?.policyCode || null, helpful });
      if (!helpful) toast.info('Thanks. HR will see this question in the list of gaps.');
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
      <div className="flex min-h-[70vh] flex-col">
        <header className="mb-5">
          <div className="label">Policy helper</div>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Ask about leave, travel, remote work and conduct</h1>
          <p className="mt-1 text-[14px] text-haze">Answers quote the policy files word for word, with the section. If the files don't cover a question, it says so instead of guessing.</p>
        </header>

        <div className="flex-1 space-y-5">
          {items.length === 0 && (
            <div className="card flex flex-col items-center gap-4 p-8 text-center">
              <Mascot size={90} />
              <p className="max-w-md text-[14px] text-haze">Try one of these, or type your own.</p>
              <div className="flex max-w-2xl flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => <button key={s} className="chip hover:border-lilac hover:text-lilac" onClick={() => ask(s)}>{s}</button>)}
              </div>
            </div>
          )}
          {items.map((i) => (
            <div key={i.key} className="space-y-2">
              <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-lilac px-4 py-2.5 text-[14px] text-white">{i.question}</div>
              {!i.answer && !i.error && <div className="w-fit rounded-2xl bg-plum px-4 py-3 font-mono text-[12px] text-haze">Searching the policies…</div>}
              {i.error && <div className="w-fit rounded-2xl border border-coral/50 bg-plum px-4 py-3 text-[13px] text-coral">{i.error}</div>}
              {i.answer && <Answer item={i} onAsk={ask} onVote={vote} />}
            </div>
          ))}
          <div ref={end} />
        </div>

        <form onSubmit={(e) => { e.preventDefault(); ask(); }} className="sticky bottom-0 mt-6 flex gap-2 bg-night/95 py-3">
          <input className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask a policy question…" maxLength={500} aria-label="Your question" />
          <button className="btn-primary shrink-0" disabled={busy || !q.trim()}>Ask</button>
        </form>
      </div>

      <aside className="space-y-5">
        <div className="card p-5">
          <SectionTitle title="Policy files" />
          <ul className="space-y-2.5 text-[13px]">
            {docs.map((d) => (
              <li key={d.filename}>
                <div className="font-semibold">{d.title}</div>
                <div className="font-mono text-[11px] text-haze">{d.doc_id} · {d.sections} sections{d.builtIn ? '' : ' · uploaded'}</div>
              </li>
            ))}
          </ul>
          {isAdmin && <Link to="/admin/settings?tab=policies" className="chip mt-4 hover:border-lilac">Upload a policy file →</Link>}
          {status && <p className="mt-4 text-[11px] text-haze">Search: {status.mode}{status.model ? ` (${status.model}, runs on this server)` : ''}.</p>}
        </div>
        {gaps && (
          <div className="card p-5">
            <SectionTitle title="Questions to fix">Refused or marked wrong by people. Add the missing rules to a policy file.</SectionTitle>
            <div className="mb-3 flex gap-3 font-mono text-[11px]">
              <span className="text-mint">{gaps.helpful} helpful</span><span className="text-coral">{gaps.notHelpful} wrong</span><span className="text-haze">{gaps.refused} refused</span>
            </div>
            <ul className="space-y-2 text-[13px]">
              {gaps.items.slice(0, 8).map((g, n) => (
                <li key={n} className="border-l-2 border-plum-3 pl-2.5">
                  <div>{g.question}</div>
                  <div className="font-mono text-[10px] text-haze">{g.helpful === false ? `marked wrong · ${g.answered_with || 'refused'}` : 'refused'}</div>
                </li>
              ))}
              {gaps.items.length === 0 && <li className="text-haze">Nothing yet.</li>}
            </ul>
          </div>
        )}
      </aside>
    </div>
  );
}

function Answer({ item, onAsk, onVote }) {
  const a = item.answer;
  const [open, setOpen] = useState(false);
  const refused = a.source === 'Not covered by policy';
  return (
    <div className="card max-w-[92%] p-4">
      {refused ? (
        <>
          <p className="text-[14px]">{a.answer}</p>
          {a.closest?.length > 0 && (
            <div className="mt-3">
              <div className="label mb-1.5">Closest sections, in case they help</div>
              <div className="flex flex-wrap gap-2">{a.closest.map((c) => <button key={c.policyCode} className="chip hover:border-lilac" onClick={() => onAsk(c.section.replace(/^[\d.]+\s*/, ''))}>{c.policyCode} · {c.section}</button>)}</div>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="text-[15px] leading-relaxed">{a.answer}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="chip border-lilac/60 text-lilac">{a.policyCode}</span>
            <span className="chip">{a.section}</span>
            <span className={`chip ${a.confidence === 'high' ? 'border-mint/50 text-mint' : 'border-amber/50 text-amber'}`}>{a.confidence} confidence</span>
            <button className="chip hover:border-lilac" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? 'Hide' : 'Show'} full section</button>
          </div>
          {open && (
            <blockquote className="mt-3 border-l-2 border-lilac pl-3 text-[13px] text-bone/85">
              <div className="label mb-1">{a.docTitle}</div>
              {a.quote.map((l, n) => <p key={n} className="mb-1">“{l}”</p>)}
            </blockquote>
          )}
          {a.related?.length > 0 && <p className="mt-2 text-[12px] text-haze">Also related: {a.related.map((r) => r.policyCode).join(', ')}</p>}
        </>
      )}
      <div className="mt-3 flex items-center gap-2 border-t border-plum-3 pt-2.5 text-[12px] text-haze">
        {item.voted === undefined ? (
          <>
            <span>Was this right?</span>
            <button className="chip hover:border-mint hover:text-mint" onClick={() => onVote(item, true)}>Yes</button>
            <button className="chip hover:border-coral hover:text-coral" onClick={() => onVote(item, false)}>No</button>
          </>
        ) : <span>{item.voted ? 'Thanks for the feedback.' : 'Noted. HR will see it.'}</span>}
      </div>
    </div>
  );
}
