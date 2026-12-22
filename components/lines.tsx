"use client";
import { useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";

export type Series = { id: string; label: string; points: [number, number][] };
type Props = { title: string; sub: string; kind: "usd" | "pct" | "num"; total?: Series; series: Series[]; start: string[]; source?: { name: string; url: string }; unit?: string; add?: string };

// Okabe and Ito's set, which stays apart for color-blind readers. A line keeps its color until it's removed.
const COLORS = ["#0072b2", "#d55e00", "#009e73", "#cc79a7", "#e69f00", "#56b4e9"];
const W = 1000, H = 440, L = 56, R = 225, T = 14, B = 34;

function scale(lo: number, hi: number) {
  const raw = (hi - lo || 1) / 5, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const from = Math.floor(lo / step) * step, out: number[] = [];
  for (let v = from; v < hi + step * 0.999; v += step) out.push(+v.toFixed(6));
  return { ticks: out, step };
}

/** Lines over time, with a crosshair, named ends, and a menu to add more. */
export function Lines({ title, sub, kind, total, series, start, source, unit = "", add = "Add a line" }: Props) {
  const [slots, setSlots] = useState<(string | null)[]>(() => COLORS.map((_, i) => start[i] ?? null));
  const [year, setYear] = useState<number | null>(null);
  const shown = [...(total ? [{ ...total, color: "var(--ink)", slot: -1 }] : []), ...slots.flatMap((id, i) => { const s = id && series.find((x) => x.id === id); return s ? [{ ...s, color: COLORS[i], slot: i }] : []; })];
  const all = shown.flatMap((s) => s.points), years = [...new Set(all.map((p) => p[0]))].sort((a, b) => a - b), y0 = years[0], y1 = years[years.length - 1];
  const vals = all.map((p) => p[1]), { ticks, step } = scale(kind === "usd" ? 0 : Math.min(...vals), kind === "pct" ? Math.min(100, Math.max(...vals)) : Math.max(...vals));
  const top = kind === "pct" ? Math.min(100, ticks[ticks.length - 1]) : ticks[ticks.length - 1], low = ticks[0];
  const X = (v: number) => L + ((v - y0) / (y1 - y0 || 1)) * (W - L - R), Y = (v: number) => H - B - ((v - low) / (top - low || 1)) * (H - T - B);
  const say = (v: number, axis?: boolean) => (kind === "usd" ? `$${axis && Number.isInteger(step) ? v.toFixed(0) : v.toFixed(2)}` : `${axis && Number.isInteger(step) ? v.toFixed(0) : v.toFixed(1)}${kind === "pct" ? "%" : ""}`) + (axis ? "" : unit);
  // Names sit at each line's last point, nudged apart where lines finish close together.
  const ends = shown.map((s) => ({ s, x: X(s.points[s.points.length - 1][0]), y: Y(s.points[s.points.length - 1][1]) + 5 })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 18);
  const over = ends.length ? ends[ends.length - 1].y - (H - B + 4) : 0;
  if (over > 0) { ends[ends.length - 1].y -= over; for (let i = ends.length - 2; i >= 0; i--) ends[i].y = Math.min(ends[i].y, ends[i + 1].y - 18); }
  const move = (e: PointerEvent<SVGSVGElement>) => { const b = e.currentTarget.getBoundingClientRect(), at = y0 + ((((e.clientX - b.left) / b.width) * W - L) / (W - L - R)) * (y1 - y0); setYear(years.reduce((a, c) => (Math.abs(c - at) < Math.abs(a - at) ? c : a), y0)); };
  const key = (e: KeyboardEvent) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!d) return; e.preventDefault(); const i = year === null ? (d > 0 ? -1 : years.length) : years.indexOf(year); setYear(years[Math.max(0, Math.min(years.length - 1, i + d))]); };
  const at = year === null ? [] : shown.flatMap((s) => { const p = s.points.find((q) => q[0] === year); return p ? [{ s, v: p[1] }] : []; }).sort((a, b) => b.v - a.v);
  const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
  const every = Math.ceil(years.length / 12), full = slots.every(Boolean);
  return (
    <div className="lines">
      <h3>{title}</h3><p className="sub">{sub}{source && <> Source: <a href={source.url}>{source.name}</a></>}</p>
      <div className="line-keys">{shown.map((s) => <span key={s.id}><i style={{ background: s.color }} />{clip(s.label, 34)}{s.slot >= 0 && shown.length > 1 && <button type="button" aria-label={`Remove ${s.label}`} onClick={() => setSlots(slots.map((x) => (x === s.id ? null : x)))}>×</button>}</span>)}
        {series.length > start.length && <select aria-label={add} value="" disabled={full} onChange={(e) => { const i = slots.indexOf(null); if (i >= 0) setSlots(slots.map((x, n) => (n === i ? e.target.value : x))); }}><option value="">{full ? "Remove one to add another" : add}</option>{series.filter((s) => !slots.includes(s.id)).sort((a, b) => a.label.localeCompare(b.label)).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>}</div>
      <div className="scatter"><div className="plot">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" tabIndex={0} aria-label={`${title}, ${y0} to ${y1}. Use the arrow keys to read each year, or open the table below.`} onPointerMove={move} onPointerLeave={() => setYear(null)} onKeyDown={key} onBlur={() => setYear(null)}>
          {ticks.filter((v) => v <= top + 1e-9).map((v) => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="var(--line)" /><text x={L - 9} y={Y(v) + 4} textAnchor="end">{say(v, true)}</text></g>)}
          {years.filter((_, i) => (years.length - 1 - i) % every === 0).map((v) => <text key={v} x={X(v)} y={H - 8} textAnchor="middle">{v}</text>)}
          {year !== null && <line x1={X(year)} x2={X(year)} y1={T} y2={H - B} stroke="var(--muted)" />}
          {[...shown].reverse().map((s) => <g key={s.id}><path d={s.points.map(([x, y], i) => `${i ? "L" : "M"}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join("")} fill="none" stroke={s.color} strokeWidth={s.slot < 0 ? 3 : 2.25} strokeLinejoin="round" strokeLinecap="round" />
            {s.points.filter((p, i) => i === s.points.length - 1 || p[0] === year).map((p) => <circle key={p[0]} cx={X(p[0])} cy={Y(p[1])} r="5" fill={s.color} stroke="var(--card)" strokeWidth="2" />)}</g>)}
          {ends.map(({ s, x, y }) => <text key={s.id} x={x + 11} y={y} className={`lab ${s.slot < 0 ? "hot" : ""}`}>{clip(s.label, 29)}</text>)}
        </svg>
        {year !== null && at.length > 0 && <div className="tip" role="status" style={{ left: `${(X(year) / W) * 100}%`, top: "4%", transform: `translateX(${X(year) > W * 0.5 ? "calc(-100% - 14px)" : "14px"})` }}><b>{year}</b>{at.map(({ s, v }) => <span key={s.id} className="tip-row"><i style={{ background: s.color }} />{clip(s.label, 26)}<strong>{say(v)}</strong></span>)}</div>}
      </div></div>
      <details><summary>See the numbers</summary><div className="scroll"><table><thead><tr><th>Year</th>{shown.map((s) => <th key={s.id}>{s.label}</th>)}</tr></thead><tbody>{years.map((v) => <tr key={v}><td>{v}</td>{shown.map((s) => { const p = s.points.find((q) => q[0] === v); return <td key={s.id} className="n">{p ? say(p[1]) : "Not published"}</td>; })}</tr>)}</tbody></table></div></details>
    </div>
  );
}
