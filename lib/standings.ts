import { rollup } from "./promise.ts";
import type { Project } from "./types";

/** A league only holds teams whose numbers are measured the same way, from one source. */
export type League = { key: string; name: string; source: string; by: "agency" | "state"; teamWord: string; rules: string };
export const LEAGUES: League[] = [
  { key: "federal-construction", name: "Federal construction", source: "usaspending-contracts", by: "agency", teamWord: "agency", rules: "Construction contracts of $100M and up. We compare each contract's first value and end date with today's." },
  { key: "highways", name: "Highway megaprojects", source: "fhwa", by: "state", teamWord: "state", rules: "Highway projects big enough for federal oversight. We compare the baseline cost and finish date with today's. A finish date that passed with no update counts as a miss." },
  { key: "federal-tech", name: "Federal technology", source: "it-dashboard", by: "agency", teamWord: "department", rules: "Technology projects, using each department's planned and projected numbers. Departments can reset their own plan, so these look better than the other leagues." },
  { key: "new-york-city", name: "New York City", source: "nyc", by: "agency", teamWord: "agency", rules: "City projects of $100M and up. We compare the first budget and forecast the city published with today's." },
];
export const MIN_JUDGED = 4;

const SHORT: Record<string, string> = {
  "Department of the Army": "Army", "Department of the Navy": "Navy", "Department of the Air Force": "Air Force", "Department of State": "State",
  "U.S. Customs and Border Protection": "Border Protection", "Public Buildings Service": "GSA Buildings", "U.S. Coast Guard": "Coast Guard",
  "Federal Highway Administration": "Fed. Highways", "National Institutes of Health": "NIH", "Departmental Offices": "Treasury Offices",
  "Department of Veterans Affairs": "Veterans Affairs", "Department of the Treasury": "Treasury", "Department of Defense": "Defense",
  "Department of Commerce": "Commerce", "Department of Transportation": "Transportation", "General Services Administration": "GSA",
  "NYC Department of Transportation": "Transportation", "NYC Department of Design and Construction": "Design & Construction",
  "NYC Department of Environmental Protection": "Water & Environment", "NYC Economic Development Corporation": "Economic Development",
};

export type Team = {
  slug: string; name: string; short: string; projects: number;
  budget: { hit: number; of: number }; time: { hit: number; of: number };
  /** Share of all budget and date checks passed, 0 to 100. */
  hitRate: number | null; onBudgetPct: number | null; onTimePct: number | null;
  /** Total cost now vs. total original cost, for projects with both. */
  costGrowthPct: number | null; medianDelayDays: number | null;
  /** Promise scores rolled up by dollars, 0 to 100. */
  promise: number | null; promiseCost: number | null; promiseTime: number | null;
  ranked: boolean; rank: number | null;
};

const pct = (hit: number, of: number) => (of ? (hit / of) * 100 : null);
export const onBudget = (p: Project) => (p.costChangePct === null ? null : !p.flags.includes("cost_up"));
export const onTime = (p: Project) => (p.delayDays === null ? null : !p.flags.includes("late") && !p.flags.includes("date_passed"));

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function teamStats(name: string, projects: Project[], today = new Date().toISOString().slice(0, 10)): Team {
  const kept = rollup(projects, today);
  const b = projects.map(onBudget).filter((x) => x !== null), t = projects.map(onTime).filter((x) => x !== null);
  const budget = { hit: b.filter(Boolean).length, of: b.length }, time = { hit: t.filter(Boolean).length, of: t.length };
  const priced = projects.filter((p) => p.costChangePct !== null);
  const was = priced.reduce((s, p) => s + p.cost.original!, 0), now = priced.reduce((s, p) => s + p.cost.current!, 0);
  return {
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), name, short: SHORT[name] ?? name, projects: projects.length,
    budget, time, hitRate: pct(budget.hit + time.hit, budget.of + time.of), onBudgetPct: pct(budget.hit, budget.of), onTimePct: pct(time.hit, time.of),
    costGrowthPct: was ? (now / was - 1) * 100 : null, medianDelayDays: median(projects.flatMap((p) => p.delayDays ?? [])),
    promise: kept.score.value, promiseCost: kept.cost.value, promiseTime: kept.time.value,
    ranked: budget.of >= MIN_JUDGED && time.of >= MIN_JUDGED, rank: null,
  };
}

export const leagueProjects = (all: Project[], l: League) => all.filter((p) => p.source === l.source && p[l.by]);
export const teamProjects = (all: Project[], l: League, team: Team) => leagueProjects(all, l).filter((p) => p[l.by] === team.name);

export function standings(all: Project[], league: League): { teams: Team[]; average: Team } {
  const members = leagueProjects(all, league), groups = new Map<string, Project[]>();
  for (const p of members) groups.set(p[league.by]!, [...(groups.get(p[league.by]!) ?? []), p]);
  const teams = [...groups].map(([name, ps]) => teamStats(name, ps))
    .sort((a, b) => Number(b.ranked) - Number(a.ranked) || (b.promise ?? -1) - (a.promise ?? -1) || b.projects - a.projects || a.name.localeCompare(b.name));
  teams.forEach((t, i) => {
    if (t.ranked) t.rank = i && teams[i - 1].promise === t.promise ? teams[i - 1].rank : i + 1;
  });
  return { teams, average: teamStats("League average", members) };
}
