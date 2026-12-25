import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, errorText } from '../api/api';
import { ROLE_LABELS } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Band, ErrorBox, Loading, Modal, PolicyQuote, SectionTitle, Tabs } from '../ui/kit';

export default function AdminPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'accounts';
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="label">Admin</div>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Accounts, policies, roles and the audit log</h1>
        </div>
        <Tabs value={tab} onChange={(t) => setParams({ tab: t })} tabs={[
          { id: 'accounts', label: 'Accounts' }, { id: 'policies', label: 'Policy files' }, { id: 'roles', label: 'Open roles' }, { id: 'audit', label: 'Audit log' }]} />
      </header>
      {tab === 'accounts' && <Accounts />}
      {tab === 'policies' && <Policies />}
      {tab === 'roles' && <Roles />}
      {tab === 'audit' && <Audit />}
    </div>
  );
}

function Accounts() {
  const toast = useToast();
  const [users, setUsers] = useState(null);
  const [people, setPeople] = useState([]);
  const [form, setForm] = useState({ email: '', name: '', role: 'employee', password: '', employee_id: '' });
  const [error, setError] = useState('');
  const load = useCallback(() => api.users().then(setUsers).catch((e) => setError(errorText(e))), []);
  useEffect(() => { load(); api.getEmployees().then(setPeople).catch(() => {}); }, [load]);
  const create = async (e) => {
    e.preventDefault();
    try {
      await api.createUser({ ...form, employee_id: form.employee_id || null });
      toast.success(`Account made for ${form.email}.`);
      setForm({ email: '', name: '', role: 'employee', password: '', employee_id: '' });
      load();
    } catch (err) {
      toast.error(errorText(err));
    }
  };
  if (error) return <ErrorBox text={error} onRetry={load} />;
  if (!users) return <Loading />;
  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <section className="card p-5">
        <SectionTitle title="Accounts" />
        <ul className="divide-y divide-plum-3/60 text-[13px]">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap justify-between gap-2 py-2.5">
              <span><span className="font-semibold">{u.name}</span><span className="block text-haze">{u.email}</span></span>
              <span className="chip self-center">{ROLE_LABELS[u.role]}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="card p-5">
        <SectionTitle title="New account">Passwords are stored as salted hashes. Share it with the person privately.</SectionTitle>
        <form onSubmit={create} className="space-y-3">
          <label className="block"><span className="label">Name</span><input className="field mt-1" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label className="block"><span className="label">Email</span><input type="email" className="field mt-1" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label>
          <label className="block"><span className="label">Role</span>
            <select className="field mt-1" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select></label>
          {form.role === 'employee' && (
            <label className="block"><span className="label">Their employee record</span>
              <select className="field mt-1" value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })}>
                <option value="">None</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.department}</option>)}
              </select></label>
          )}
          <label className="block"><span className="label">Password (8+ characters)</span><input type="password" minLength={8} className="field mt-1" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required autoComplete="new-password" /></label>
          <button className="btn-primary">Create account</button>
        </form>
      </section>
    </div>
  );
}

function Policies() {
  const toast = useToast();
  const [docs, setDocs] = useState(null);
  const [last, setLast] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.policyDocuments().then(setDocs).catch((e) => toast.error(errorText(e))), [toast]);
  useEffect(() => { load(); }, [load]);
  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await api.uploadPolicy(file);
      setLast(r);
      toast.success(`${r.filename}: ${r.sections} sections added. The helper can answer from it now.`);
      load();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (d) => {
    try { await api.deletePolicy(d.id); toast.success(`${d.filename} removed.`); load(); } catch (e) { toast.error(errorText(e)); }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <section className="card p-5">
        <SectionTitle title="Policy files">The four built-in files come with the app. Uploaded files can be removed.</SectionTitle>
        {!docs ? <Loading /> : (
          <ul className="divide-y divide-plum-3/60 text-[13px]">
            {docs.map((d) => (
              <li key={d.filename} className="flex items-center justify-between gap-3 py-2.5">
                <span><span className="font-semibold">{d.title}</span><span className="block font-mono text-[11px] text-haze">{d.filename} · {d.doc_id} · {d.sections} sections</span></span>
                {d.builtIn ? <span className="chip">built-in</span> : <button className="font-mono text-[11px] text-coral" onClick={() => remove(d)}>REMOVE</button>}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="card p-5">
        <SectionTitle title="Upload a policy">
          TXT, MD, PDF or DOCX, up to 2 MB. Put each rule under a heading like "2.1 Sick leave" or "## Sick leave". A line "Policy Code: ABC-123" sets the code shown in answers.
        </SectionTitle>
        <input type="file" accept=".txt,.md,.pdf,.docx" className="field" disabled={busy} onChange={(e) => upload(e.target.files[0])} aria-label="Policy file" />
        {last && (
          <div className="mt-4">
            <div className="label mb-2">How {last.filename} was read</div>
            <ul className="space-y-2 text-[13px]">
              {last.preview.map((p) => <li key={p.section}><span className="font-semibold">{p.section}</span><span className="block text-haze">{p.lines.join(' ')}</span></li>)}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

function Roles() {
  const toast = useToast();
  const [roles, setRoles] = useState(null);
  const [form, setForm] = useState({ title: '', department: 'Engineering', level: 2, skills: '', description: '' });
  const [cands, setCands] = useState(null);
  const load = useCallback(() => api.openRoles().then(setRoles).catch((e) => toast.error(errorText(e))), [toast]);
  useEffect(() => { load(); }, [load]);
  const add = async (e) => {
    e.preventDefault();
    try {
      await api.addRole({ ...form, level: Number(form.level), skills: form.skills.split(',').map((s) => s.trim()).filter(Boolean) });
      toast.success('Role opened.');
      setForm({ ...form, title: '', skills: '', description: '' });
      load();
    } catch (err) {
      toast.error(errorText(err));
    }
  };
  const toggle = async (r) => {
    try { await api.setRoleStatus(r.id, r.status === 'open' ? 'closed' : 'open'); load(); } catch (err) { toast.error(errorText(err)); }
  };
  const showCands = async (r) => {
    try { setCands(await api.candidates(r.id)); } catch (err) { toast.error(errorText(err)); }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <section className="card p-5">
        <SectionTitle title="Open roles">Filling a role from inside can keep someone who was thinking of leaving.</SectionTitle>
        {!roles ? <Loading /> : (
          <ul className="space-y-2.5">
            {roles.map((r) => (
              <li key={r.id} className={`rounded-xl border border-plum-3 bg-night p-3.5 ${r.status === 'closed' ? 'opacity-50' : ''}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span><span className="font-semibold">{r.title}</span> <span className="text-[12px] text-haze">· {r.department} · level {r.level}</span></span>
                  <span className="flex gap-3">
                    {r.status === 'open' && <button className="font-mono text-[11px] text-lilac" onClick={() => showCands(r)}>CANDIDATES</button>}
                    <button className="font-mono text-[11px] text-haze hover:text-bone" onClick={() => toggle(r)}>{r.status === 'open' ? 'CLOSE' : 'REOPEN'}</button>
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">{r.skills.map((s) => <span key={s} className="chip">{s}</span>)}</div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="card p-5">
        <SectionTitle title="Open a role" />
        <form onSubmit={add} className="space-y-3">
          <label className="block"><span className="label">Title</span><input className="field mt-1" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="label">Department</span><input className="field mt-1" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} required /></label>
            <label className="block"><span className="label">Level</span>
              <select className="field mt-1" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>{[1, 2, 3, 4, 5].map((l) => <option key={l}>{l}</option>)}</select></label>
          </div>
          <label className="block"><span className="label">Skills, separated by commas</span><input className="field mt-1" value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} /></label>
          <label className="block"><span className="label">Description</span><textarea className="field mt-1" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          <button className="btn-primary">Open role</button>
        </form>
      </section>
      <Modal open={Boolean(cands)} onClose={() => setCands(null)} title={cands ? `Inside candidates: ${cands.role.title}` : ''} wide>
        {cands && (
          <>
            {cands.candidates.length === 0 ? <p className="text-[13px] text-haze">Nobody has these skills on their profile.</p> : (
              <ul className="divide-y divide-plum-3/60">
                {cands.candidates.map((c) => (
                  <li key={c.employee_id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-[13px]">
                    <span>
                      <Link to={`/employees/${c.employee_id}`} className="font-semibold hover:text-lilac">{c.name}</Link> <span className="text-haze">· {c.role}, {c.department}</span>
                      <span className="block text-[12px] text-haze">Has: {c.matched.join(', ')}{c.missing.length ? ` · Missing: ${c.missing.join(', ')}` : ''}{!c.eligibleByTenure ? ' · under 9 months' : ''}</span>
                    </span>
                    <span className="flex items-center gap-3"><span className="num font-bold text-lilac">{Math.round(c.score * 100)}%</span><Band level={c.riskLevel} size="sm" /></span>
                  </li>
                ))}
              </ul>
            )}
            {cands.policy && <PolicyQuote policy={cands.policy} />}
          </>
        )}
      </Modal>
    </div>
  );
}

function Audit() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api.audit(300).then(setRows).catch((e) => setError(errorText(e))), []);
  useEffect(() => { load(); }, [load]);
  if (error) return <ErrorBox text={error} onRetry={load} />;
  if (!rows) return <Loading />;
  return (
    <section className="card p-5">
      <SectionTitle title="Audit log">Who viewed or changed what, newest first. Sign-ins, risk views, edits, imports, exits and policy uploads are all recorded.</SectionTitle>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-[13px]">
          <thead><tr className="border-b border-plum-3">{['When', 'Who', 'Did', 'About'].map((h) => <th key={h} className="label py-2 pr-3 font-normal">{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-plum-3/40">
                <td className="num py-2 pr-3 text-[12px] text-haze">{new Date(`${r.at}Z`).toLocaleString()}</td>
                <td className="py-2 pr-3">{r.actor} <span className="text-[11px] text-haze">{ROLE_LABELS[r.role] || ''}</span></td>
                <td className="py-2 pr-3">{r.action}</td>
                <td className="py-2 pr-3 text-haze">{r.target}{r.detail ? ` · ${r.detail}` : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
