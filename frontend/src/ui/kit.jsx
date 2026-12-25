import React, { useEffect, useId, useRef, useState } from 'react';
import { BAND } from '../api/api';

/* ─────────────────────────────────────────────────────────────
   Nira, the mascot: a soft lilac character with an HR badge.
   Her eyes follow the pointer and she blinks now and then.
   ───────────────────────────────────────────────────────────── */
export function Mascot({ size = 120, mood = 'calm', className = '' }) {
  const ref = useRef(null);
  const [look, setLook] = useState({ x: 0, y: 0 });
  const gid = useId().replace(/:/g, '');
  useEffect(() => {
    const move = (e) => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / 400);
      setLook({ x: (dx / d) * 3.2 * k, y: (dy / d) * 2.6 * k });
    };
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, []);
  const worried = mood === 'worried';
  return (
    <svg ref={ref} viewBox="0 0 120 120" width={size} height={size} className={className} role="img" aria-label="Nira, the Nirnaya mascot">
      <defs>
        <radialGradient id={`b${gid}`} cx="38%" cy="30%" r="75%">
          <stop offset="0" stopColor="#EEE7FF" />
          <stop offset=".45" stopColor="#C4B2F8" />
          <stop offset="1" stopColor="#8F78E6" />
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="112" rx="30" ry="4" fill="#0E0B16" opacity=".45" />
      <path d="M44 22c-3-12 4-18 9-12 2 3 2 8 1 13" fill={`url(#b${gid})`} />
      <path d="M76 22c3-12-4-18-9-12-2 3-2 8-1 13" fill={`url(#b${gid})`} />
      <path d="M18 92c0-38 19-66 42-66s42 28 42 66c0 8-6 12-14 12H32c-8 0-14-4-14-12z" fill={`url(#b${gid})`} />
      <rect x="33" y="98" width="17" height="10" rx="5" fill="#B9A5F5" />
      <rect x="70" y="98" width="17" height="10" rx="5" fill="#B9A5F5" />
      <g style={{ transformOrigin: '60px 58px' }} className="animate-blink">
        <ellipse cx={47 + look.x} cy={58 + look.y} rx="6.5" ry={worried ? 6 : 8} fill="#0E0B16" />
        <ellipse cx={73 + look.x} cy={58 + look.y} rx="6.5" ry={worried ? 6 : 8} fill="#0E0B16" />
        <circle cx={49 + look.x} cy={55 + look.y} r="2" fill="#F3EEE4" />
        <circle cx={75 + look.x} cy={55 + look.y} r="2" fill="#F3EEE4" />
      </g>
      {worried && <path d="M40 45l12 4M80 45l-12 4" stroke="#0E0B16" strokeWidth="2.5" strokeLinecap="round" />}
      {/* HR badge on a lanyard */}
      <path d="M50 70l10 10 10-10" stroke="#0E0B16" strokeWidth="1.6" fill="none" />
      <rect x="51" y="79" width="18" height="13" rx="2.5" fill="#F3EEE4" stroke="#0E0B16" strokeWidth="1.6" />
      <rect x="54" y="82" width="5" height="5" rx="1" fill="#9FE3C9" />
      <path d="M61 83h5M61 86h4" stroke="#0E0B16" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/* Retro perspective grid floor. Adapted from Magic UI's Retro Grid
   (https://21st.dev/@dillionverma/components/retro-grid) with our colours. */
export function RetroGrid({ angle = 68, className = '', opacity = 0.55 }) {
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden [perspective:220px] ${className}`} style={{ opacity }} aria-hidden="true">
      <div className="absolute inset-0" style={{ transform: `rotateX(${angle}deg)` }}>
        <div
          className="animate-grid"
          style={{
            backgroundRepeat: 'repeat', backgroundSize: '56px 56px', height: '300vh', inset: '0% 0px',
            marginLeft: '-50%', transformOrigin: '100% 0 0', width: '600vw',
            backgroundImage: 'linear-gradient(to right, rgba(185,165,245,.55) 1px, transparent 0), linear-gradient(to bottom, rgba(185,165,245,.55) 1px, transparent 0)',
          }}
        />
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-transparent via-transparent to-night" />
    </div>
  );
}

export function Band({ level, score, size = 'md' }) {
  const b = BAND[level] || BAND.Low;
  const s = size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border-2 border-ink font-mono font-bold uppercase tracking-wider text-ink ${s}`} style={{ background: b.color }}>
      {b.text}{score !== undefined && <span className="num">{Math.round(score * 100)}%</span>}
    </span>
  );
}

/* Semicircle dial, like an old analogue meter. The needle points at the score. */
export function Dial({ score = 0, level = 'Low', size = 220, label = 'Risk of leaving' }) {
  const r = 80;
  const angle = -90 + 180 * Math.min(1, Math.max(0, score));
  const seg = (from, to, color) => {
    const a0 = Math.PI * (1 - from), a1 = Math.PI * (1 - to);
    const p = (a) => `${100 + r * Math.cos(a)} ${100 - r * Math.sin(a)}`;
    return <path d={`M ${p(a0)} A ${r} ${r} 0 0 1 ${p(a1)}`} stroke={color} strokeWidth="16" fill="none" />;
  };
  return (
    <figure className="flex flex-col items-center" style={{ width: size }}>
      <svg viewBox="0 0 200 118" width={size} aria-label={`${label}: ${Math.round(score * 100)} percent, ${level}`} role="img">
        {seg(0, 0.2, '#9FE3C9')}
        {seg(0.2, 0.4, '#F2B45C')}
        {seg(0.4, 1, '#F0786A')}
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => {
          const a = Math.PI * (1 - t);
          return <line key={t} x1={100 + 64 * Math.cos(a)} y1={100 - 64 * Math.sin(a)} x2={100 + 70 * Math.cos(a)} y2={100 - 70 * Math.sin(a)} stroke="#A99FC8" strokeWidth="1.5" />;
        })}
        <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: '100px 100px', transition: 'transform .7s cubic-bezier(.2,.9,.25,1.2)' }}>
          <line x1="100" y1="100" x2="100" y2="34" stroke="#F3EEE4" strokeWidth="3.5" strokeLinecap="round" />
        </g>
        <circle cx="100" cy="100" r="8" fill="#0E0B16" stroke="#F3EEE4" strokeWidth="2.5" />
      </svg>
      <figcaption className="-mt-1 text-center">
        <div className="num text-4xl font-bold" style={{ color: (BAND[level] || BAND.Low).color }}>{Math.round(score * 100)}%</div>
        <div className="label mt-1">{label}</div>
      </figcaption>
    </figure>
  );
}

/* Each fact's push on the score, in percentage points. Right = raises risk. */
export function DriverBars({ drivers = [], max }) {
  const rows = drivers.filter((d) => Math.abs(d.effect) >= 0.1);
  const m = max || Math.max(5, ...rows.map((d) => Math.abs(d.effect)));
  return (
    <ul className="space-y-2.5">
      {rows.map((d) => {
        const w = (Math.abs(d.effect) / m) * 50;
        const up = d.effect > 0;
        return (
          <li key={d.feature} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_3.5rem] items-center gap-3">
            <span className="truncate text-[13px] text-bone/90" title={d.text}>{d.label}</span>
            <span className="relative h-3.5 rounded-sm bg-night">
              <span className="absolute inset-y-0 left-1/2 w-px bg-plum-3" />
              <span
                className={`absolute inset-y-0 rounded-sm border border-ink ${up ? 'bg-coral' : 'bg-mint'}`}
                style={up ? { left: '50%', width: `${w}%` } : { right: '50%', width: `${w}%` }}
              />
            </span>
            <span className={`num text-right text-[12px] ${up ? 'text-coral' : 'text-mint'}`}>{up ? '+' : '−'}{Math.abs(d.effect).toFixed(1)}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function Stat({ label, value, note, tone }) {
  return (
    <div className="card p-4">
      <div className="label">{label}</div>
      <div className={`num mt-2 text-3xl font-bold ${tone || 'text-bone'}`}>{value}</div>
      {note && <div className="mt-1 text-[12px] text-haze">{note}</div>}
    </div>
  );
}

export function SectionTitle({ index, title, children, action }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        {index && <div className="label mb-1">{index}</div>}
        <h2 className="text-lg font-medium text-bone">{title}</h2>
        {children && <p className="mt-1 max-w-2xl text-[13px] text-haze">{children}</p>}
      </div>
      {action}
    </div>
  );
}

export function Loading({ text = 'Loading…' }) {
  return (
    <div className="flex items-center gap-3 p-6 text-haze" role="status">
      <span className="h-3 w-3 animate-ping rounded-full bg-lilac" />
      <span className="font-mono text-[12px] uppercase tracking-widest">{text}</span>
    </div>
  );
}

export function ErrorBox({ text, onRetry }) {
  return (
    <div className="card flex flex-wrap items-center justify-between gap-3 border-coral/60 p-4" role="alert">
      <p className="text-[13px] text-coral">{text}</p>
      {onRetry && <button className="btn-ghost" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="card flex flex-col items-center gap-3 p-10 text-center">
      <Mascot size={84} />
      <div className="font-display text-sm">{title}</div>
      {children && <div className="max-w-sm text-[13px] text-haze">{children}</div>}
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="inline-flex gap-1 rounded-full border border-plum-3 bg-night p-1" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`rounded-full px-4 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors ${value === t.id ? 'bg-lilac text-ink' : 'text-haze hover:text-bone'}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }) {
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/70 p-4 pt-[8vh]" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}
        className={`card-raised w-full animate-rise p-6 ${wide ? 'max-w-3xl' : 'max-w-lg'}`}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-base">{title}</h3>
          <button onClick={onClose} className="rounded-full p-1 text-haze hover:text-bone" aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* One slider row for a model fact. */
export function FactSlider({ fact, value, onChange, changed }) {
  const shown = fact.options ? fact.options[value] : fact.key === 'pay_ratio' ? `${Math.round((value - 1) * 100) >= 0 ? '+' : ''}${Math.round((value - 1) * 100)}%` : `${value}${fact.unit ? ` ${fact.unit}` : ''}`;
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-2 text-[13px]">
        <span className={changed ? 'text-lilac' : 'text-bone/90'}>{fact.label}{changed && ' •'}</span>
        <span className="num text-[12px] text-haze">{shown}</span>
      </span>
      <input type="range" min={fact.min} max={fact.max} step={fact.step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1.5 w-full accent-[#B9A5F5]" aria-label={fact.label} />
    </label>
  );
}

/* Line chart for risk over time. Thin line, quiet grid, band lines at 20% and 40%,
   a hover readout and a hidden table for screen readers. */
export function TrendChart({ points = [], valueKey = 'score', height = 180, label = 'Risk over time', bands = true }) {
  const [hover, setHover] = useState(null);
  const W = 640, H = height, L = 36, R = 12, T = 12, B = 26;
  if (!points.length) return <p className="text-[13px] text-haze">No history yet.</p>;
  const vals = points.map((p) => p[valueKey]);
  const max = Math.max(0.5, Math.ceil(Math.max(...vals) * 10) / 10);
  const x = (i) => L + (points.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (points.length - 1));
  const y = (v) => T + (1 - v / max) * (H - T - B);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[valueKey]).toFixed(1)}`).join(' ');
  const fmtDate = (s) => new Date(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const ticks = [0, max / 2, max];
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    points.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; });
    setHover(best);
  };
  const h = hover !== null ? points[hover] : null;
  return (
    <figure className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={label} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#3D2F68" strokeWidth="1" />
            <text x={L - 6} y={y(t) + 4} textAnchor="end" className="fill-haze font-mono text-[10px]">{Math.round(t * 100)}%</text>
          </g>
        ))}
        {bands && [0.2, 0.4].filter((b) => b < max).map((b) => (
          <g key={b}>
            <line x1={L} x2={W - R} y1={y(b)} y2={y(b)} stroke={b === 0.4 ? '#F0786A' : '#F2B45C'} strokeDasharray="4 4" strokeWidth="1" opacity=".55" />
            <text x={W - R} y={y(b) - 4} textAnchor="end" className="font-mono text-[9px]" fill={b === 0.4 ? '#F0786A' : '#F2B45C'}>{b === 0.4 ? 'HIGH' : 'MEDIUM'}</text>
          </g>
        ))}
        <path d={path} fill="none" stroke="#B9A5F5" strokeWidth="2" strokeLinejoin="round" />
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p[valueKey])} r={hover === i ? 5 : 3} fill={p.sample ? '#0E0B16' : '#B9A5F5'} stroke="#B9A5F5" strokeWidth="1.5" />
        ))}
        {[0, points.length - 1].filter((v, i, a) => a.indexOf(v) === i).map((i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor={i ? 'end' : 'start'} className="fill-haze font-mono text-[10px]">{fmtDate(points[i].at)}</text>
        ))}
        {h && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="#A99FC8" strokeWidth="1" opacity=".5" />}
      </svg>
      {h && (
        <div className="pointer-events-none absolute top-0 rounded-lg border-2 border-ink bg-bone px-2.5 py-1.5 text-[12px] text-ink shadow-print-sm"
          style={{ left: `min(calc(${(x(hover) / W) * 100}% + 8px), calc(100% - 150px))` }}>
          <div className="num font-bold">{Math.round(h[valueKey] * 100)}%</div>
          <div className="text-[11px]">{fmtDate(h.at)}{h.sample ? ' · sample' : ''}</div>
        </div>
      )}
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>{points.map((p, i) => <tr key={i}><td>{p.at}</td><td>{Math.round(p[valueKey] * 100)}%</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

/* Horizontal bar list: one row per item, value on the right. */
export function BarList({ rows = [], max, format = (v) => v, color = '#B9A5F5', onSelect }) {
  const m = max || Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.key || r.label}>
          <button type="button" disabled={!onSelect} onClick={() => onSelect?.(r)}
            className="grid w-full grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_3.5rem] items-center gap-3 rounded-lg px-1 py-1 text-left transition-colors enabled:hover:bg-plum-2">
            <span className="truncate text-[13px] text-bone/90">{r.label}</span>
            <span className="h-3 rounded-sm bg-night">
              <span className="block h-3 rounded-sm border border-ink" style={{ width: `${Math.max(2, (r.value / m) * 100)}%`, background: r.color || color }} />
            </span>
            <span className="num text-right text-[12px] text-haze">{format(r.value)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function SampleTag({ show = true }) {
  if (!show) return null;
  return <span className="chip border-amber/50 text-amber" title="Made by the seed script for the demo, not a real record">sample data</span>;
}

export function PolicyQuote({ policy, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  if (!policy) return null;
  return (
    <div className="mt-2">
      <button type="button" onClick={() => setOpen((o) => !o)} className="chip hover:border-lilac hover:text-lilac" aria-expanded={open}>
        {open ? '−' : '+'} {policy.policyCode}
      </button>
      {open && (
        <blockquote className="mt-2 border-l-2 border-lilac pl-3 text-[13px] leading-relaxed text-bone/85">
          {(policy.quote || []).map((q, i) => <p key={i} className="mb-1">“{q}”</p>)}
        </blockquote>
      )}
    </div>
  );
}
