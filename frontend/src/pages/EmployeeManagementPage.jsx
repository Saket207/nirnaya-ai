import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, errorText, FACTS, factsOf, pct } from '../api/api';
import { useToast } from '../context/ToastContext';
import { Band, BarList, Empty, ErrorBox, Loading, Modal, SectionTitle, Stat, Tabs } from '../ui/kit';

const DEPARTMENTS = ['Engineering', 'Data & AI', 'Cybersecurity & IT', 'Product', 'Design & UX', 'Sales', 'Customer Success',
  'Marketing', 'Human Resources', 'Finance & Operations'];

export default function EmployeeManagementPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'people';
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="label">Directory</div>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">People, imports and exits</h1>
        </div>
        <Tabs value={tab} onChange={(t) => setParams({ tab: t })}
          tabs={[{ id: 'people', label: 'People' }, { id: 'import', label: 'Import CSV' }, { id: 'exits', label: 'Exit log' }]} />
      </header>
      {tab === 'people' && <People />}
      {tab === 'import' && <Import />}
      {tab === 'exits' && <Exits />}
    </div>
  );
}

function People() {
  const toast = useToast();
  const [people, setPeople] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const load = useCallback(() => api.getEmployees().then(setPeople).catch((e) => setError(errorText(e))), []);
  useEffect(() => { load(); }, [load]);
  const shown = useMemo(() => (people || []).filter((p) => `${p.name} ${p.role} ${p.department}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name)), [people, q]);

  const remove = async () => {
    try {
      await api.deleteEmployee(removing.id);
      toast.success(`${removing.name} deleted, with their history.`);
      setRemoving(null);
      load();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  if (error) return <ErrorBox text={error} onRetry={load} />;
  if (!people) return <Loading />;
  return (
    <section className="card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <input className="field max-w-sm" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search people" />
        <button className="btn-primary" onClick={() => setEditing({})}>Add person</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-[13px]">
          <thead><tr className="border-b border-plum-3">{['Name', 'Team', 'Level', 'Risk', ''].map((h) => <th key={h} className="label py-2 pr-3 font-normal">{h}</th>)}</tr></thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id} className="border-b border-plum-3/50">
                <td className="py-2.5 pr-3"><Link to={`/employees/${p.id}`} className="font-semibold hover:text-lilac">{p.name}</Link><div className="text-[12px] text-haze">{p.role}</div></td>
                <td className="py-2.5 pr-3 text-haze">{p.department}</td>
                <td className="num py-2.5 pr-3">{p.JobLevel}</td>
                <td className="py-2.5 pr-3"><Band level={p.riskLevel} score={p.riskScore} size="sm" /></td>
                <td className="py-2.5 text-right">
                  <button className="mr-3 font-mono text-[11px] text-lilac" onClick={() => setEditing(p)}>EDIT</button>
                  <button className="font-mono text-[11px] text-coral" onClick={() => setRemoving(p)}>DELETE</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && <EditModal person={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      <Modal open={Boolean(removing)} onClose={() => setRemoving(null)} title="Delete this person?">
        <p className="text-[14px]">This deletes <b>{removing?.name}</b> and their history, actions, check-ins and pulse answers. It can't be undone.</p>
        <p className="mt-2 text-[13px] text-haze">If they left the company, use <b>Record exit</b> on their page instead. That keeps the record for the exit log.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setRemoving(null)}>Cancel</button>
          <button className="btn bg-coral text-ink shadow-print" onClick={remove}>Delete</button>
        </div>
      </Modal>
    </section>
  );
}

function EditModal({ person, onClose, onSaved }) {
  const toast = useToast();
  const isNew = !person.id;
  const [form, setForm] = useState(() => ({
    name: person.name || '', role: person.role || '', department: person.department || DEPARTMENTS[0],
    skills: (person.skills || []).map((s) => (typeof s === 'string' ? s : s.name)).join(', '),
    ...factsOf(person.id ? person : { tenure_months: 0, engagement_score: 3, WorkLifeBalance: 3, JobLevel: 1, overtime_hours: 0, time_since_promotion_months: 0 }),
  }));
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.role.trim()) { toast.error('Name and role are needed.'); return; }
    setBusy(true);
    const body = { ...form, name: form.name.trim(), role: form.role.trim(), skills: form.skills.split(',').map((s) => s.trim()).filter(Boolean) };
    try {
      if (isNew) await api.createEmployee(body); else await api.updateEmployee(person.id, body);
      toast.success(isNew ? 'Added and scored.' : 'Saved. The score is updated.');
      onSaved();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={isNew ? 'Add a person' : `Edit ${person.name}`} wide>
      <form onSubmit={save} className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block"><span className="label">Name</span><input className="field mt-1" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="block"><span className="label">Role</span><input className="field mt-1" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} /></label>
          <label className="block"><span className="label">Department</span>
            <select className="field mt-1" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })}>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}</select></label>
        </div>
        <label className="block"><span className="label">Skills, separated by commas</span><input className="field mt-1" value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} /></label>
        <div className="grid gap-3 sm:grid-cols-3">
          {FACTS.map((f) => (
            <label key={f.key} className="block">
              <span className="label">{f.label}{f.unit ? ` (${f.unit})` : ''}</span>
              {f.options ? (
                <select className="field mt-1" value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: Number(e.target.value) })}>{f.options.map((o, i) => <option key={o} value={i}>{o}</option>)}</select>
              ) : (
                <input type="number" className="field mt-1" min={f.min} max={f.max} step={f.step} value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value === '' ? '' : Number(e.target.value) })} />
              )}
            </label>
          ))}
        </div>
        <p className="text-[12px] text-haze">Pay vs. same level: 1.00 means the median pay for the job level; 0.90 is 10% below it. Engagement, balance, environment and involvement go from 1 (low) to 4 (high).</p>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}

function Import() {
  const toast = useToast();
  const [file, setFile] = useState(null);
  const [check, setCheck] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (dryRun) => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await api.importCsv(file, dryRun);
      setCheck(r);
      if (!dryRun) toast.success(`Imported: ${r.added} added, ${r.updated} updated.`);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <div className="card p-5">
        <SectionTitle index="01" title="Upload a CSV">
          Columns: name, role, department, then any of the 13 facts. Rows with an id update that person; rows without one match by name and department, or are added. The file is checked first and nothing is saved until you press Import.
        </SectionTitle>
        <div className="space-y-3">
          <button className="btn-ghost" onClick={() => api.importTemplate().catch((e) => toast.error(errorText(e)))}>Download template</button>
          <input type="file" accept=".csv,text/csv" className="field" onChange={(e) => { setFile(e.target.files[0]); setCheck(null); }} aria-label="CSV file" />
          <div className="flex gap-2">
            <button className="btn-primary" disabled={!file || busy} onClick={() => run(true)}>Check file</button>
            <button className="btn-mint" disabled={!file || busy || !check?.dryRun || check.added + check.updated === 0} onClick={() => run(false)}>Import</button>
          </div>
          <p className="text-[12px] text-haze">Tip: the Export CSV on the Overview page uses the same columns, so you can export, edit in Excel and import back.</p>
        </div>
      </div>
      <div className="card p-5">
        <SectionTitle index="02" title={check ? (check.dryRun ? 'Check result' : 'Imported') : 'Result'} />
        {!check ? <p className="text-[13px] text-haze">Choose a file and press Check file.</p> : (
          <>
            <div className="grid grid-cols-3 gap-3">
              <Stat label="To add" value={check.added} tone="text-mint" />
              <Stat label="To update" value={check.updated} />
              <Stat label="Errors" value={check.errorCount} tone={check.errorCount ? 'text-coral' : 'text-bone'} />
            </div>
            {check.errors.length > 0 && (
              <div className="mt-4">
                <div className="label mb-1.5">Rows with errors are skipped</div>
                <ul className="max-h-56 space-y-1 overflow-y-auto font-mono text-[12px]">
                  {check.errors.map((e, i) => <li key={i}><span className="text-coral">row {e.row}</span> · {e.field}: {e.message}</li>)}
                </ul>
              </div>
            )}
            {check.preview.length > 0 && (
              <ul className="mt-4 space-y-1 text-[13px]">
                {check.preview.map((p) => <li key={p.row}><span className="num text-haze">row {p.row}</span> · {p.name}, {p.department} <span className="text-lilac">({p.action})</span></li>)}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function Exits() {
  const toast = useToast();
  const [r, setR] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api.exits().then(setR).catch((e) => setError(errorText(e))), []);
  useEffect(() => { load(); }, [load]);
  const undo = async (x) => {
    try { await api.undoExit(x.id); toast.success(`${x.name} is back in the directory.`); load(); } catch (e) { toast.error(errorText(e)); }
  };
  if (error) return <ErrorBox text={error} onRetry={load} />;
  if (!r) return <Loading />;
  if (!r.total) return <Empty title="No exits recorded yet">When someone leaves, open their page and press Record exit. This log then shows if the model saw it coming, on your own company's data.</Empty>;
  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="People who left" value={r.total} />
        <Stat label="Flagged before leaving" value={r.flaggedHighOrMedium} note="High or Medium" tone="text-mint" />
        <Stat label="Caught rate" value={r.caughtRate != null ? pct(r.caughtRate) : '–'} />
        <Stat label="Chose to leave" value={r.voluntary} note="not retired or let go" />
      </section>
      <p className="text-[13px] text-haze">{r.note}</p>
      <section className="grid gap-6 lg:grid-cols-[1fr_1.6fr]">
        <div className="card p-5">
          <SectionTitle title="Why people left" />
          <BarList rows={r.byReason.map((b) => ({ key: b.reason, label: b.reason, value: b.count }))} format={(v) => `${v}`} />
        </div>
        <div className="card p-5">
          <SectionTitle title="Exits" />
          <ul className="divide-y divide-plum-3/60">
            {r.exits.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-[13px]">
                <span>
                  <span className="font-semibold">{x.name}</span> <span className="text-haze">· {x.role}, {x.department}</span>
                  <span className="block text-[12px] text-haze">Left {x.left_on} · {x.reason}{x.note ? ` · ${x.note}` : ''}</span>
                </span>
                <span className="flex items-center gap-3">
                  <Band level={x.last_level || 'Low'} score={x.last_score} size="sm" />
                  <button className="font-mono text-[11px] text-lilac" onClick={() => undo(x)}>UNDO</button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
