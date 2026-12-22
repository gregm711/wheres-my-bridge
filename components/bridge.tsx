import Link from "next/link";
import { STATUS_TEXT } from "@/lib/format";
import type { Status } from "@/lib/types";

/** The status breakdown, drawn as a bridge: each stretch of deck is that status's share of projects. */
export function StatusBridge({ parts, total, current, href }: { parts: { s: Status; n: number }[]; total: number; current: string; href: (s: Status) => string }) {
  const W = 1200, Y = 214, H = 24;
  const T = [250, 600, 950]; // towers
  const top = 48, sag = (x: number, a: number, b: number) => { const t = (x - a) / (b - a); return top + 4 * (Y - 34 - top) * t * (1 - t); };
  const spans: [number, number][] = [[-100, 250], [250, 600], [600, 950], [950, 1300]];
  const cable = spans.map(([a, b]) => { const pts = Array.from({ length: 25 }, (_, i) => a + ((b - a) * i) / 24); return "M" + pts.map((x) => `${x.toFixed(1)} ${sag(x, a, b).toFixed(1)}`).join("L"); }).join("");
  const hangers = spans.flatMap(([a, b]) => Array.from({ length: 13 }, (_, i) => a + ((b - a) * (i + 1)) / 14)).filter((x) => x > 0 && x < W).map((x) => { const s = spans.find(([a, b]) => x >= a && x <= b)!; return `M${x.toFixed(1)} ${sag(x, ...s).toFixed(1)}V${Y}`; }).join("");
  const shown = parts.filter((p) => p.n);
  const deck = shown.map((p, i) => {
    const before = shown.slice(0, i).reduce((s, q) => s + q.n, 0);
    return { ...p, x: (before / Math.max(total, 1)) * W, w: (p.n / Math.max(total, 1)) * W };
  });
  return (
    <svg className="span" viewBox={`0 0 ${W} 330`} role="group" aria-label="Every tracked project, by status">
      <path d={hangers} className="hanger" /><path d={cable} className="cable" />
      {T.map((x) => <g key={x} className="tower"><rect x={x - 17} y={top - 18} width="9" height="270" /><rect x={x + 8} y={top - 18} width="9" height="270" /><rect x={x - 17} y={top + 6} width="34" height="8" /><rect x={x - 17} y={top + 70} width="34" height="8" /><rect x={x - 30} y="290" width="60" height="20" rx="4" /></g>)}
      <g className="cars" aria-hidden="true">
        <g className="car c1"><rect y={Y - 15} width="34" height="11" rx="3" /><rect x="7" y={Y - 22} width="18" height="9" rx="3" /></g>
        <g className="car c2"><rect y={Y - 26} width="46" height="22" rx="2" /><rect x="48" y={Y - 19} width="14" height="15" rx="3" /></g>
        <g className="car c3"><rect y={Y - 15} width="30" height="11" rx="3" /><rect x="6" y={Y - 22} width="16" height="9" rx="3" /></g>
      </g>
      {deck.map(({ s, n, x, w }) => (
        <Link key={s} href={href(s)} scroll={false} prefetch={false} aria-current={current === s || undefined} aria-label={`${STATUS_TEXT[s].label}: ${n} projects`}>
          <title>{`${STATUS_TEXT[s].label}: ${n} projects`}</title>
          {s === "no_baseline"
            ? <rect x={x + 3} y={Y + 1.5} width={Math.max(2, w - 6)} height={H - 3} rx="4" className="unknown" />
            : <rect x={x + 1.5} y={Y} width={Math.max(2, w - 3)} height={H} rx="4" fill={`var(--${{ on_track: "ok", slipping: "slip", off_track: "off", gone_quiet: "quiet" }[s]})`} />}
          {w > 90 && <text x={x + w / 2} y={Y + H + 30} textAnchor="middle">{Math.round((n / total) * 100)}%</text>}
        </Link>
      ))}
    </svg>
  );
}
