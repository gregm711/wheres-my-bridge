import type { ReactNode } from "react";
import { duration, money, STATUS_TEXT } from "@/lib/format";
import type { Art } from "@/lib/art";
import type { Team } from "@/lib/standings";
import type { Project, Status } from "@/lib/types";

type Box = { x: number; y: number; w: number; h: number };
const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Every team in a league: right is better on budget, up is better on time. */
export function LeagueChart({ teams, average, href, art }: { teams: Team[]; average: Team; href: (t: Team) => string; art: (t: Team) => Art }) {
  const W = 1100, H = 560, L = 58, R = 34, T = 20, B = 52;
  const X = (v: number) => L + (v / 100) * (W - L - R), Y = (v: number) => H - B - (v / 100) * (H - T - B);
  const ranked = teams.filter((t) => t.ranked), rOf = (t: Team) => 13 + Math.sqrt(t.projects) * 0.9;
  const taken: Box[] = ranked.map((t) => ({ x: X(t.onBudgetPct!) - rOf(t), y: Y(t.onTimePct!) - rOf(t), w: rOf(t) * 2, h: rOf(t) * 2 }));
  const labels = ranked.map((t) => {
    const cx = X(t.onBudgetPct!), cy = Y(t.onTimePct!), r = rOf(t), w = t.short.length * 8.2 + 4, h = 18;
    const spots: Box[] = [
      { x: cx + r + 4, y: cy - 9, w, h }, { x: cx - r - 4 - w, y: cy - 9, w, h }, { x: cx - w / 2, y: cy - r - 21, w, h }, { x: cx - w / 2, y: cy + r + 3, w, h },
      { x: cx + r, y: cy - r - 16, w, h }, { x: cx + r, y: cy + r, w, h }, { x: cx - r - w, y: cy - r - 16, w, h }, { x: cx - r - w, y: cy + r, w, h },
    ];
    const free = spots.find((s) => s.x >= L && s.x + s.w <= W - 2 && s.y >= 0 && s.y + s.h <= H - B && !taken.some((b) => hits(b, s)));
    if (free) taken.push(free);
    return free; // no room means no label: the table and tooltip still name it
  });
  const ax = X(average.onBudgetPct ?? 50), ay = Y(average.onTimePct ?? 50);
  return (
    <svg className="chart quad" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Teams by share of projects on budget and on time. The table below has every value.">
      {[0, 25, 50, 75, 100].map((v) => <g key={v}>
        <line x1={X(v)} x2={X(v)} y1={T} y2={H - B} stroke="var(--line)" /><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="var(--line)" />
        <text x={X(v)} y={H - B + 18} textAnchor="middle">{v}%</text><text x={L - 8} y={Y(v) + 4} textAnchor="end">{v}%</text>
      </g>)}
      <line x1={ax} x2={ax} y1={T} y2={H - B} className="ref" /><line x1={L} x2={W - R} y1={ay} y2={ay} className="ref" />
      <text x={W - R - 6} y={T + 18} textAnchor="end" className="corner">Hits both</text><text x={L + 8} y={H - B - 10} className="corner">Misses both</text>
      <text x={L + 8} y={T + 18} className="corner">On time, over budget</text><text x={W - R - 6} y={H - B - 10} textAnchor="end" className="corner">On budget, late</text>
      <text x={(L + W - R) / 2} y={H - 8} textAnchor="middle" className="axis">Projects on budget →</text>
      <text transform={`translate(14 ${(T + H - B) / 2}) rotate(-90)`} textAnchor="middle" className="axis">Projects on time →</text>
      {ranked.map((t) => <a key={t.slug} href={href(t)} aria-label={`${t.name}: ${Math.round(t.onBudgetPct!)}% on budget, ${Math.round(t.onTimePct!)}% on time, ${t.projects} projects`}>
        <title>{`${t.name}\n${Math.round(t.onBudgetPct!)}% on budget (${t.budget.hit} of ${t.budget.of})\n${Math.round(t.onTimePct!)}% on time (${t.time.hit} of ${t.time.of})`}</title>
        <circle cx={X(t.onBudgetPct!)} cy={Y(t.onTimePct!)} r={Math.max(14, rOf(t) + 4)} className="hit" />
        <circle cx={X(t.onBudgetPct!)} cy={Y(t.onTimePct!)} r={rOf(t)} fill="var(--card)" stroke="var(--line)" strokeWidth="2" className="blob" />
        {art(t).src ? <><clipPath id={`q-${t.slug}`}><circle cx={X(t.onBudgetPct!)} cy={Y(t.onTimePct!)} r={rOf(t) - 1} /></clipPath><image href={art(t).src!} x={X(t.onBudgetPct!) - rOf(t)} y={Y(t.onTimePct!) - rOf(t)} width={rOf(t) * 2} height={rOf(t) * 2} preserveAspectRatio="xMidYMid slice" clipPath={`url(#q-${t.slug})`} style={{ pointerEvents: "none" }} /></> : <circle cx={X(t.onBudgetPct!)} cy={Y(t.onTimePct!)} r={rOf(t) - 1} fill="var(--bar)" style={{ pointerEvents: "none" }} />}
      </a>)}
      {ranked.map((t, i) => labels[i] && <text key={t.slug} x={labels[i]!.x + 2} y={labels[i]!.y + 14} className="team">{t.short}</text>)}
    </svg>
  );
}

const DOT: Record<Status, (x: number, y: number) => ReactNode> = {
  on_track: (x, y) => <circle cx={x} cy={y} r="6" fill="var(--ok)" />,
  slipping: (x, y) => <rect x={x - 5} y={y - 5} width="10" height="10" transform={`rotate(45 ${x} ${y})`} fill="var(--slip)" />,
  off_track: (x, y) => <path d={`M${x - 3} ${y - 7}h6l4 4v6l-4 4h-6l-4-4v-6z`} fill="var(--off)" />,
  gone_quiet: (x, y) => <rect x={x - 5.5} y={y - 5.5} width="11" height="11" rx="2" fill="var(--quiet)" />,
  no_baseline: (x, y) => <circle cx={x} cy={y} r="5" fill="var(--none)" />,
};

/** One team's "shot chart": each mark is a project, and the target is the green box. */
export function ShotChart({ projects }: { projects: Project[] }) {
  const W = 760, H = 440, L = 66, R = 24, T = 18, B = 50;
  const shots = projects.filter((p) => p.costChangePct !== null && p.delayDays !== null);
  if (shots.length < 2) return null;
  const x0 = -1, x1 = 6, y0 = -40, y1 = 120;
  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  const X = (yrs: number) => L + ((clamp(yrs, x0, x1) - x0) / (x1 - x0)) * (W - L - R), Y = (v: number) => H - B - ((clamp(v, y0, y1) - y0) / (y1 - y0)) * (H - T - B);
  const off = shots.filter((p) => p.delayDays! / 365.25 > x1 || p.delayDays! / 365.25 < x0 || p.costChangePct! > y1 || p.costChangePct! < y0).length;
  return <>
    <svg className="chart quad" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`${shots.length} projects by delay and cost change. The projects are listed below.`}>
      <rect x={X(x0)} y={Y(5)} width={X(90 / 365.25) - X(x0)} height={Y(y0) - Y(5)} fill="var(--ok)" opacity=".12" />
      {[-40, 0, 40, 80, 120].map((v) => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke={v ? "var(--line)" : "var(--muted)"} /><text x={L - 8} y={Y(v) + 4} textAnchor="end">{v > 0 ? "+" : ""}{v}%</text></g>)}
      {[-1, 0, 1, 2, 3, 4, 5, 6].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={T} y2={H - B} stroke={v ? "var(--line)" : "var(--muted)"} /><text x={X(v)} y={H - B + 18} textAnchor="middle">{v}</text></g>)}
      <text x={X(x0) + 8} y={Y(y0) - 10} className="corner">On target</text>
      <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" className="axis">Years late →</text>
      <text transform={`translate(14 ${(T + H - B) / 2}) rotate(-90)`} textAnchor="middle" className="axis">Cost change →</text>
      {shots.map((p) => { const x = X(p.delayDays! / 365.25), y = Y(p.costChangePct!); return (
        <a key={p.id} href={`/projects/${p.id}`} aria-label={`${p.name}: ${STATUS_TEXT[p.status].label}`}>
          <title>{`${p.name}\n${p.costChangePct! > 0 ? "+" : ""}${p.costChangePct}% cost, now ${money(p.cost.current)}\n${Math.abs(p.delayDays!) < 15 ? "No change in date" : `${duration(p.delayDays!)} ${p.delayDays! > 0 ? "late" : "early"}`}`}</title>
          <circle cx={x} cy={y} r="12" className="hit" /><g className="blob" stroke="var(--card)" strokeWidth="1.5">{DOT[p.status](x, y)}</g>
        </a>); })}
    </svg>
    {off > 0 && <p className="fine">{off} project{off === 1 ? " is" : "s are"} beyond the edge of this chart, so {off === 1 ? "it sits" : "they sit"} on the border.</p>}
  </>;
}
