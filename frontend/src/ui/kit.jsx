import React, { useEffect, useId, useRef, useState } from 'react';
import { CircleAlert, Sparkles, X } from 'lucide-react';
import { BAND } from '../api/api';

/* The Nirnaya emblem: a small retro badge used for empty states and greetings.
   (Replaces the old mascot; the moods map to an icon.) */
export function Mascot({ size = 120, mood = 'calm', className = '' }) {
  const Icon = mood === 'worried' ? CircleAlert : Sparkles;
  return (
    <span className={`inline-flex items-center justify-center rounded-[28%] bg-ink text-lilac shadow-print-lilac ${className}`}
      style={{ width: size * 0.62, height: size * 0.62 }} aria-hidden="true">
      <Icon style={{ width: size * 0.28, height: size * 0.28 }} />
    </span>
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
            backgroundImage: 'linear-gradient(to right, rgba(217,104,76,.28) 1px, transparent 0), linear-gradient(to bottom, rgba(217,104,76,.28) 1px, transparent 0)',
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
    <span className={`inline-flex items-center gap-1.5 rounded-full border font-mono font-bold uppercase tracking-wider ${b.pill} ${s}`}>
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
        {seg(0, 0.2, '#2E7D32')}
        {seg(0.2, 0.4, '#B26A00')}
        {seg(0.4, 1, '#C62828')}
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => {
          const a = Math.PI * (1 - t);
          return <line key={t} x1={100 + 64 * Math.cos(a)} y1={100 - 64 * Math.sin(a)} x2={100 + 70 * Math.cos(a)} y2={100 - 70 * Math.sin(a)} stroke="#7A736E" strokeWidth="1.5" />;
        })}
        <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: '100px 100px', transition: 'transform .7s cubic-bezier(.2,.9,.25,1.2)' }}>
          <line x1="100" y1="100" x2="100" y2="34" stroke="#312C29" strokeWidth="3.5" strokeLinecap="round" />
        </g>
        <circle cx="100" cy="100" r="8" fill="#312C29" stroke="#312C29" strokeWidth="2.5" />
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
            <span className="truncate text-[13px] text-stone" title={d.text}>{d.label}</span>
            <span className="relative h-3 rounded-full bg-sand">
              <span className="absolute inset-y-0 left-1/2 w-px bg-plum-3" />
              <span
                className={`absolute inset-y-0 animate-fade rounded-full transition-[width] duration-500 ${up ? 'bg-coral/85' : 'bg-mint/85'}`}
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

/* Counts a number up from zero when it first appears ("40%" -> 0%..40%). Text that isn't a number is shown as is. */
export function CountUp({ value, duration = 700 }) {
  const m = typeof value === 'string' || typeof value === 'number' ? String(value).match(/^(\D*)(\d+(?:\.\d+)?)(.*)$/) : null;
  const target = m ? parseFloat(m[2]) : 0;
  const decimals = m && m[2].includes('.') ? m[2].split('.')[1].length : 0;
  const [n, setN] = useState(m ? 0 : target);
  useEffect(() => {
    if (!m) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setN(target); return undefined; }
    let raf; const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / duration);
      setN(target * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  if (!m) return value;
  return <>{m[1]}{n.toFixed(decimals)}{m[3]}</>;
}

export function Stat({ label, value, note, tone }) {
  return (
    <div className="card retro-card p-5">
      <div className="label">{label}</div>
      <div className={`num mt-2 text-[28px] font-bold leading-none ${tone || 'text-ink'}`}><CountUp value={value} /></div>
      {note && <div className="mt-1 text-[12px] text-haze">{note}</div>}
    </div>
  );
}

export function SectionTitle({ index, title, children, action }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        {index && <div className="label mb-1 text-lilac">{index}</div>}
        <h2 className="text-[17px] font-bold text-ink">{title}</h2>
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
      <div className="text-sm font-bold text-ink">{title}</div>
      {children && <div className="max-w-sm text-[13px] text-haze">{children}</div>}
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="inline-flex gap-1 rounded-full border border-plum-3 bg-white p-1 shadow-soft" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`rounded-full px-4 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors ${value === t.id ? 'bg-ink text-white' : 'text-haze hover:bg-sand hover:text-ink'}`}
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
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 pt-[8vh] backdrop-blur-sm" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}
        className={`card-raised w-full animate-rise p-6 ${wide ? 'max-w-3xl' : 'max-w-lg'}`}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-ink">{title}</h3>
          <button onClick={onClose} className="rounded-full p-1.5 text-haze hover:bg-sand hover:text-ink" aria-label="Close"><X className="h-4 w-4" /></button>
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
        className="mt-1.5 w-full accent-[#D9684C]" aria-label={fact.label} />
    </label>
  );
}

/* Line chart for risk over time. Thin line, quiet grid, band lines at 20% and 40%,
   a hover readout and a hidden table for screen readers. */
export function TrendChart({ points = [], valueKey = 'score', height = 180, label = 'Risk over time', bands = true }) {
  const [hover, setHover] = useState(null);
  const box = useRef(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    if (!box.current || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const H = height, L = 36, R = 12, T = 12, B = 26;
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
    <figure className="relative" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={label} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#DED1C9" strokeWidth="1" />
            <text x={L - 6} y={y(t) + 4} textAnchor="end" className="fill-haze font-mono text-[10px]">{Math.round(t * 100)}%</text>
          </g>
        ))}
        {bands && [0.2, 0.4].filter((b) => b < max).map((b) => (
          <g key={b}>
            <line x1={L} x2={W - R} y1={y(b)} y2={y(b)} stroke={b === 0.4 ? '#C62828' : '#B26A00'} strokeDasharray="4 4" strokeWidth="1" opacity=".55" />
            <text x={W - R} y={y(b) - 4} textAnchor="end" className="font-mono text-[9px]" fill={b === 0.4 ? '#C62828' : '#B26A00'}>{b === 0.4 ? 'HIGH' : 'MEDIUM'}</text>
          </g>
        ))}
        <defs>
          <linearGradient id="trendFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#D9684C" stopOpacity=".22" />
            <stop offset="1" stopColor="#D9684C" stopOpacity="0" />
          </linearGradient>
        </defs>
        {points.length > 1 && <path d={`${path} L ${x(points.length - 1)} ${y(0)} L ${x(0)} ${y(0)} Z`} fill="url(#trendFill)" />}
        <path d={path} fill="none" stroke="#D9684C" strokeWidth="2" strokeLinejoin="round" />
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p[valueKey])} r={hover === i ? 5 : 3} fill={p.sample ? '#FFFFFF' : '#D9684C'} stroke="#D9684C" strokeWidth="1.5" />
        ))}
        {[0, points.length - 1].filter((v, i, a) => a.indexOf(v) === i).map((i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor={i ? 'end' : 'start'} className="fill-haze font-mono text-[10px]">{fmtDate(points[i].at)}</text>
        ))}
        {h && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="#7A736E" strokeWidth="1" opacity=".5" />}
      </svg>
      {h && (
        <div className="pointer-events-none absolute top-0 rounded-lg border-2 border-ink bg-white px-2.5 py-1.5 text-[12px] text-ink shadow-print-sm"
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
export function BarList({ rows = [], max, format = (v) => v, color = '#D9684C', onSelect }) {
  const m = max || Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.key || r.label}>
          <button type="button" disabled={!onSelect} onClick={() => onSelect?.(r)}
            className="grid w-full grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_3.5rem] items-center gap-3 rounded-lg px-1 py-1 text-left transition-colors enabled:hover:bg-plum-2">
            <span className="truncate text-[13px] text-stone">{r.label}</span>
            <span className="h-2.5 rounded-full bg-sand">
              <span className="block h-2.5 origin-left animate-grow rounded-full transition-[width] duration-500" style={{ width: `${Math.max(2, (r.value / m) * 100)}%`, background: r.color || color }} />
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
