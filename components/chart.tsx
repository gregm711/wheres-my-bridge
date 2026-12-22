import { money, monthYear } from "@/lib/format";
import type { HistoryPoint } from "@/lib/types";

const W = 640, H = 210, L = 78, R = 20, T = 14, B = 30;
const t = (iso: string) => Date.parse(iso + "T00:00:00Z");

function niceTicks(min: number, max: number, count = 3): number[] {
  const raw = (max - min || max || 1) / count, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const out = [];
  for (let v = Math.floor(min / step) * step; v < max + step; v += step) out.push(v);
  return out;
}

/** A step line: published figures hold until the next one replaces them. */
export function StepChart({ points, kind, end }: { points: HistoryPoint[]; kind: "cost" | "completion"; end: string }) {
  const data = points
    .map((p) => ({ x: t(p.date), y: kind === "cost" ? p.cost ?? null : p.completion ? t(p.completion) : null, p }))
    .filter((d): d is { x: number; y: number; p: HistoryPoint } => d.y !== null)
    .filter((d, i, all) => i === 0 || d.y !== all[i - 1].y);
  if (data.length < 2) return null;

  const x0 = data[0].x, x1 = Math.max(t(end), data.at(-1)!.x);
  const ys = data.map((d) => d.y), lo = Math.min(...ys), hi = Math.max(...ys);
  let ticks: number[];
  if (kind === "cost") ticks = niceTicks(0, hi);
  else {
    const y0 = new Date(lo).getUTCFullYear(), y1 = new Date(hi).getUTCFullYear() + 1, by = Math.max(1, Math.ceil((y1 - y0) / 4));
    ticks = [];
    for (let y = y0; y < y1 + by; y += by) ticks.push(Date.UTC(y, 0, 1));
  }
  const yMin = ticks[0], yMax = ticks.at(-1)!;
  const X = (v: number) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R);
  const Y = (v: number) => H - B - ((v - yMin) / (yMax - yMin || 1)) * (H - T - B);
  const label = (v: number) => (kind === "cost" ? (v === 0 ? "$0" : money(v)) : String(new Date(v).getUTCFullYear()));
  const path = data.map((d, i) => (i ? `H${X(d.x).toFixed(1)}V${Y(d.y).toFixed(1)}` : `M${X(d.x).toFixed(1)} ${Y(d.y).toFixed(1)}`)).join("") + `H${X(x1).toFixed(1)}`;
  const what = kind === "cost" ? "Published cost" : "Published finish date";
  const dots = data.length <= 24;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${what} over time, ${data.length} different figures. Every value is in the history table below.`}>
      {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="var(--line)" /><text x={L - 9} y={Y(v) + 4} textAnchor="end">{label(v)}</text></g>)}
      <path d={path} fill="none" stroke="var(--bar)" strokeWidth="2" strokeLinejoin="round" />
      {data.map((d, i) => (
        <g key={i}>
          <circle className="hit" cx={X(d.x)} cy={Y(d.y)} r="12" />
          {(dots || i === 0 || i === data.length - 1) && <circle className="dot" cx={X(d.x)} cy={Y(d.y)} r="4.5" fill="var(--bar)" stroke="var(--card)" strokeWidth="2" />}
          <title>{`${monthYear(d.p.date)}: ${kind === "cost" ? money(d.y) : `due ${monthYear(d.p.completion!)}`}${d.p.note ? `. ${d.p.note}` : ""}`}</title>
        </g>
      ))}
      <text x={L} y={H - 6}>{monthYear(data[0].p.date)}</text><text x={W - R} y={H - 6} textAnchor="end">{monthYear(end)}</text>
    </svg>
  );
}
