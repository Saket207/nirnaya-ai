import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, errorText } from '../api/api';
import { useToast } from '../context/ToastContext';
import { Empty, ErrorBox, Loading, Mascot, PolicyQuote, SectionTitle, Tabs } from '../ui/kit';

const DEPARTMENTS = ['Engineering', 'Data & AI', 'Cybersecurity & IT', 'Product', 'Design & UX', 'Sales', 'Customer Success',
  'Marketing', 'Human Resources', 'Finance & Operations'];

const SAMPLE = `Riya Kapoor
Backend Developer | riya.kapoor@example.com | +91 98765 43210 | Pune
4 years of experience as a backend developer at Infosys (2021 - present).
Skills: Python, Django, PostgreSQL, Docker, AWS, Git
B.Tech in Computer Science from VIT, 2020
AWS Certified Developer - Associate (2023)`;

export default function OnboardingPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'intake';
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="label">New joiners</div>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">From resume to a first-90-days plan</h1>
          <p className="mt-1 max-w-2xl text-[14px] text-haze">The reader only uses what the text says. Anything it can't find stays empty, so you can see what to ask for.</p>
        </div>
        <Tabs value={tab} onChange={(t) => setParams({ tab: t })} tabs={[{ id: 'intake', label: 'Add a joiner' }, { id: 'joiners', label: 'Checklists' }]} />
      </header>
      {tab === 'intake' ? <Intake onDone={() => setParams({ tab: 'joiners' })} /> : <Joiners />}
    </div>
  );
}

function Intake({ onDone }) {
  const toast = useToast();
  const [mode, setMode] = useState('paste');
  const [text, setText] = useState('');
  const [profile, setProfile] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [busy, setBusy] = useState(false);
  const [chat, setChat] = useState([{ from: 'bot', text: 'Hi! Tell me about the new joiner: name, role, team, email and phone, skills, experience.' }]);
  const [msg, setMsg] = useState('');
  const fileRef = useRef(null);

  const apply = (res) => { setProfile(res.profile); setAnalysis(res.analysis); };

  const read = async () => {
    if (text.trim().length < 10) { toast.error('Paste at least a few lines of the resume.'); return; }
    setBusy(true);
    try { apply(await api.parseResumeText(text, null)); } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  };
  const uploadFile = async (file) => {
    if (!file) return;
    setBusy(true);
    try { apply(await api.uploadResume(file)); toast.success(`Read ${file.name}`); } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  };
  const send = async (e) => {
    e.preventDefault();
    const m = msg.trim();
    if (!m) return;
    setMsg('');
    setChat((c) => [...c, { from: 'me', text: m }]);
    setBusy(true);
    try {
      const res = await api.chat(m, profile);
      apply(res);
      setChat((c) => [...c, { from: 'bot', text: res.reply }]);
    } catch (err) {
      setChat((c) => [...c, { from: 'bot', text: errorText(err) }]);
    } finally {
      setBusy(false);
    }
  };

  // Re-run the analysis when HR edits the profile by hand.
  const timer = useRef();
  const edit = (patch) => {
    const next = { ...profile, ...patch };
    setProfile(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => api.analyzeProfile(next).then(setAnalysis).catch(() => {}), 350);
  };

  const add = async () => {
    if (!profile?.name || !profile?.role || !profile?.department) { toast.error('Name, role and department are needed first.'); return; }
    setBusy(true);
    try {
      const emp = await api.createEmployee({
        name: profile.name, role: profile.role, department: profile.department, tenure_months: 0,
        JobLevel: profile.JobLevel || 1, total_working_years: profile.total_years != null ? Math.round(profile.total_years) : null,
        skills: (profile.skills || []).map((s) => s.name),
        profile_details: { email: profile.email, phone: profile.phone, location: profile.location, education: profile.education,
          experience: profile.experience, certifications: profile.certifications },
      });
      const c = await api.startOnboarding(emp.id);
      toast.success(`${emp.name} added with ${c.total} checklist items${c.buddy ? ` and ${c.buddy.name} as buddy` : ''}.`);
      onDone();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
      <div className="card p-5">
        <Tabs value={mode} onChange={setMode} tabs={[{ id: 'paste', label: 'Paste' }, { id: 'upload', label: 'Upload' }, { id: 'chat', label: 'Chat' }]} />
        {mode === 'paste' && (
          <div className="mt-4 space-y-3">
            <textarea className="field min-h-[260px] font-mono text-[12px]" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the resume text here" aria-label="Resume text" />
            <div className="flex flex-wrap justify-between gap-2">
              <button className="btn-ghost px-3 py-1.5" onClick={() => setText(SAMPLE)}>Use a sample</button>
              <button className="btn-primary" disabled={busy} onClick={read}>{busy ? 'Reading…' : 'Read resume'}</button>
            </div>
          </div>
        )}
        {mode === 'upload' && (
          <div className="mt-4">
            <button type="button" onClick={() => fileRef.current?.click()} onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); uploadFile(e.dataTransfer.files[0]); }}
              className="flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-plum-3 p-10 text-center transition-colors hover:border-lilac">
              <Mascot size={70} />
              <span className="font-display text-sm">{busy ? 'Reading…' : 'Drop a PDF, DOCX or TXT'}</span>
              <span className="text-[12px] text-haze">or click to choose · up to 2 MB · scanned PDFs can't be read</span>
            </button>
            <input ref={fileRef} type="file" accept=".pdf,.docx,.txt" className="hidden" onChange={(e) => uploadFile(e.target.files[0])} />
          </div>
        )}
        {mode === 'chat' && (
          <div className="mt-4 flex h-[340px] flex-col">
            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {chat.map((c, i) => (
                <div key={i} className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[13px] ${c.from === 'me' ? 'ml-auto rounded-br-sm bg-lilac text-white' : 'rounded-bl-sm bg-night'}`}>{c.text}</div>
              ))}
            </div>
            <form onSubmit={send} className="mt-3 flex gap-2">
              <input className="field" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="e.g. Hi, I'm Arjun, joining as a data analyst" aria-label="Message" />
              <button className="btn-primary shrink-0" disabled={busy}>Send</button>
            </form>
          </div>
        )}
      </div>

      {!profile ? (
        <Empty title="No profile yet">Paste a resume, upload a file or chat. The profile and plan show up here.</Empty>
      ) : (
        <div className="space-y-6">
          <Profile profile={profile} analysis={analysis} edit={edit} onAdd={add} busy={busy} />
          {analysis && <Plan analysis={analysis} />}
        </div>
      )}
    </div>
  );
}

function Field({ label, value, onChange, type = 'text', missing }) {
  return (
    <label className="block">
      <span className={`label ${missing ? 'text-amber' : ''}`}>{label}{missing && ' · missing'}</span>
      <input className={`field mt-1 ${missing ? 'border-amber/60' : ''}`} type={type} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function Profile({ profile, analysis, edit, onAdd, busy }) {
  const [skill, setSkill] = useState('');
  const skills = profile.skills || [];
  return (
    <div className="card p-5">
      <SectionTitle index="01" title="Profile" action={analysis && <span className="chip"><span className="num">{analysis.profile_completeness}%</span> complete</span>}>
        Check what was read and fix anything wrong.
      </SectionTitle>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Name" value={profile.name} onChange={(v) => edit({ name: v })} missing={!profile.name} />
        <Field label="Role" value={profile.role} onChange={(v) => edit({ role: v })} missing={!profile.role} />
        <label className="block">
          <span className={`label ${!profile.department ? 'text-amber' : ''}`}>Department{!profile.department && ' · missing'}</span>
          <select className="field mt-1" value={profile.department || ''} onChange={(e) => edit({ department: e.target.value })}>
            <option value="">Choose…</option>
            {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
          </select>
        </label>
        <Field label="Email" type="email" value={profile.email} onChange={(v) => edit({ email: v })} missing={!profile.email} />
        <Field label="Phone" value={profile.phone} onChange={(v) => edit({ phone: v })} missing={!profile.phone} />
        <Field label="Location" value={profile.location} onChange={(v) => edit({ location: v })} />
        <Field label="Years of experience" type="number" value={profile.total_years} onChange={(v) => edit({ total_years: v === '' ? null : Number(v) })} />
        <label className="block">
          <span className="label">Job level</span>
          <select className="field mt-1" value={profile.JobLevel || 1} onChange={(e) => edit({ JobLevel: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5].map((l) => <option key={l} value={l}>Level {l}</option>)}
          </select>
        </label>
      </div>
      <div className="mt-4">
        <span className="label">Skills</span>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {skills.map((s) => (
            <button key={s.name} className="chip hover:border-coral hover:text-coral" title="Remove" onClick={() => edit({ skills: skills.filter((x) => x.name !== s.name) })}>{s.name} ✕</button>
          ))}
          <form onSubmit={(e) => { e.preventDefault(); if (skill.trim()) { edit({ skills: [...skills, { name: skill.trim(), category: 'Added by HR' }] }); setSkill(''); } }}>
            <input className="field h-7 w-32 rounded-full px-3 py-0 text-[12px]" placeholder="+ add skill" value={skill} onChange={(e) => setSkill(e.target.value)} aria-label="Add a skill" />
          </form>
        </div>
      </div>
      {(profile.education?.length > 0 || profile.experience?.length > 0 || profile.certifications?.length > 0) && (
        <div className="mt-4 grid gap-3 text-[13px] sm:grid-cols-3">
          {profile.education?.length > 0 && <div><div className="label mb-1">Education</div>{profile.education.map((e, i) => <div key={i}>{e.degree}{e.institution && `, ${e.institution}`}{e.year && ` (${e.year})`}</div>)}</div>}
          {profile.experience?.length > 0 && <div><div className="label mb-1">Experience</div>{profile.experience.map((e, i) => <div key={i}>{e.company}{e.duration && ` (${e.duration})`}</div>)}</div>}
          {profile.certifications?.length > 0 && <div><div className="label mb-1">Certificates</div>{profile.certifications.map((c, i) => <div key={i}>{c.name}{c.year && ` (${c.year})`}</div>)}</div>}
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-plum-3 pt-4">
        <p className="text-[12px] text-haze">{analysis?.missing_items?.length ? `Still missing: ${analysis.missing_items.join(', ')}.` : 'All the key fields are filled.'}</p>
        <button className="btn-mint" disabled={busy} onClick={onAdd}>Add to directory and start checklist</button>
      </div>
    </div>
  );
}

function Plan({ analysis }) {
  return (
    <div className="grid gap-6 2xl:grid-cols-[1.4fr_1fr]">
      <div className="card p-5">
        <SectionTitle index="02" title="First 90 days">Policy-linked steps carry their section. Money steps wait for the date the policy allows.</SectionTitle>
        <div className="grid gap-4 md:grid-cols-3">
          {analysis.roadmap.map((ph) => (
            <div key={ph.phase} className="rounded-xl border border-plum-3 bg-night p-4">
              <div className="label">{ph.phase}</div>
              <div className="mt-0.5 text-[13px] font-semibold">{ph.focus}</div>
              <ul className="mt-3 space-y-2.5">
                {ph.items.map((it) => (
                  <li key={it.title} className="text-[13px]">
                    <span className="num mr-1.5 text-[11px] text-haze">D{it.day}</span>{it.title}
                    {it.policy && <PolicyQuote policy={it.policy} />}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-6">
        <div className="card p-5">
          <SectionTitle index="03" title="What the resume shows" />
          <ul className="space-y-1 text-[13px]">{analysis.strengths.map((s) => <li key={s} className="flex gap-2"><span className="text-mint">✓</span>{s}</li>)}</ul>
          {analysis.opportunities.length > 0 && (
            <>
              <div className="label mb-1 mt-4">Worth asking about</div>
              <ul className="space-y-1 text-[13px] text-bone/85">{analysis.opportunities.map((s) => <li key={s}>· {s}</li>)}</ul>
            </>
          )}
        </div>
        <div className="card p-5">
          <SectionTitle index="04" title="Dates that matter">From the policy files.</SectionTitle>
          <ul className="space-y-3 text-[13px]">
            {analysis.key_dates.map((k) => (
              <li key={k.title}>
                <div className="flex justify-between gap-2"><span className="font-semibold">{k.title}</span><span className="shrink-0 text-right text-[12px] text-lilac">{k.when}</span></div>
                <PolicyQuote policy={k} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function Joiners() {
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api.joiners().then(setList).catch((e) => setError(errorText(e))), []);
  useEffect(() => { load(); }, [load]);
  if (error) return <ErrorBox text={error} onRetry={load} />;
  if (!list) return <Loading />;
  if (!list.length) return <Empty title="No checklists yet">Add a joiner to make their dated checklist.</Empty>;
  return (
    <div className="space-y-3">
      {list.map((j) => (
        <div key={j.employee_id} className="card p-4">
          <button className="flex w-full flex-wrap items-center justify-between gap-3 text-left" onClick={() => setOpen(open === j.employee_id ? null : j.employee_id)} aria-expanded={open === j.employee_id}>
            <span>
              <span className="block font-semibold">{j.name}</span>
              <span className="block text-[12px] text-haze">{j.role} · {j.department} · started {j.start_date}{j.buddy ? ` · buddy: ${j.buddy.name}` : ''}</span>
            </span>
            <span className="flex items-center gap-3">
              <span className="h-2.5 w-40 rounded-full bg-night"><span className="block h-2.5 rounded-full bg-mint" style={{ width: `${j.progress}%` }} /></span>
              <span className="num text-[12px] text-haze">{j.done}/{j.total}</span>
            </span>
          </button>
          {open === j.employee_id && <Checklist id={j.employee_id} onChange={load} />}
        </div>
      ))}
    </div>
  );
}

export function Checklist({ id, onChange, mine }) {
  const toast = useToast();
  const [c, setC] = useState(null);
  const load = useCallback(() => (mine ? api.myChecklist() : api.checklist(id)).then(setC).catch((e) => toast.error(errorText(e))), [id, mine, toast]);
  useEffect(() => { load(); }, [load]);
  if (!c) return <Loading />;
  const tick = async (t) => {
    try { await api.tickTask(t.id, !t.done); await load(); onChange?.(); } catch (e) { toast.error(errorText(e)); }
  };
  const phases = [...new Set(c.tasks.map((t) => t.phase))];
  return (
    <div className="mt-4 grid gap-4 md:grid-cols-3">
      {phases.map((p) => (
        <div key={p}>
          <div className="label mb-2">{p}</div>
          <ul className="space-y-2">
            {c.tasks.filter((t) => t.phase === p).map((t) => (
              <li key={t.id}>
                <label className="flex cursor-pointer gap-2.5 text-[13px]">
                  <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[#2E7D32]" checked={t.done} onChange={() => tick(t)} />
                  <span className={t.done ? 'text-haze line-through' : ''}>
                    {t.title}
                    <span className={`block font-mono text-[10px] ${t.overdue ? 'text-coral' : 'text-haze'}`}>{t.overdue ? 'overdue · ' : ''}due {t.due_on}{t.policy_code ? ` · ${t.policy_code}` : ''}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {c.buddy && !mine && <p className="text-[12px] text-haze md:col-span-3">Buddy: <Link className="text-lilac" to={`/employees/${c.buddy.id}`}>{c.buddy.name}</Link>, {c.buddy.role}. Picked from the same team: at least a year here and low risk.</p>}
    </div>
  );
}
