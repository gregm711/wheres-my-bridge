import raw from "../data/trends.json" with { type: "json" };
import type { Series } from "../components/lines";
import type { League, Team } from "./value";

type Raw = { total: [number, number][]; teams: Record<string, [number, number][]>; dollars: number | null; source: { name: string; url: string } };
export const trends = raw.leagues as unknown as Record<string, Raw | undefined>;

const TITLES: Record<string, string> = { "city-buses": "What a bus ride costs to run", subways: "What a subway ride costs to run", "light-rail": "What a light rail ride costs to run", "federal-payments": "Share of federal payments made correctly" };
/** A league's history, ready to draw. The first few lines shown are its biggest spenders. */
export function trendFor(l: League, focus?: Team, show = 5) {
  const t = trends[l.key];
  if (!t) return null;
  const pts = (x: Team) => t.teams[`${x.name}|${x.mode ?? ""}`];
  const have = l.teams.filter(pts).sort((a, b) => b.spent - a.spent);
  if (focus && !pts(focus)) return null;
  const twice = new Set(have.map((x) => x.label).filter((n, i, all) => all.indexOf(n) !== i));
  const series: Series[] = have.map((x) => ({ id: x.id, label: twice.has(x.label) ? `${x.label} ${x.mode}` : x.label, points: pts(x) }));
  const long = series.filter((s) => s.points.length >= 6).slice(0, show).map((s) => s.id);
  return { title: TITLES[l.key], sub: t.dollars ? `In ${t.dollars} dollars, so inflation doesn't count as a rise.` : "Programs come and go from this list, so the total isn't the same set every year.", kind: t.dollars ? ("usd" as const) : ("pct" as const),
    total: { id: "total", label: t.dollars ? "United States" : "All programs", points: t.total }, series, start: focus ? [focus.id] : long, source: t.source };
}
