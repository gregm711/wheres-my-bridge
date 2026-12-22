import type { Project } from "./types";

export const STATUSES = ["on_track", "slipping", "off_track", "gone_quiet", "no_baseline"] as const;
export const LEVELS = ["federal", "state", "local"] as const;
export const SORTS = ["cost", "cost_change", "delay", "name"] as const;

export type Query = {
  q: string; status: string; level: string; state: string; source: string; agency: string;
  sort: (typeof SORTS)[number]; limit: number; offset: number;
};

/** Parse URL params strictly. Unknown values become errors, never silent fallbacks. */
export function parseQuery(params: URLSearchParams, defaultLimit = 50): { query: Query; errors: string[] } {
  const errors: string[] = [];
  const oneOf = (key: string, allowed: readonly string[]) => {
    const v = (params.get(key) ?? "").trim();
    if (v && !allowed.includes(v)) errors.push(`${key} must be one of: ${allowed.join(", ")}`);
    return v;
  };
  const int = (key: string, fallback: number, min: number, max: number) => {
    const raw = params.get(key);
    if (raw === null || raw === "") return fallback;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < min || n > max) {
      errors.push(`${key} must be a whole number from ${min} to ${max}`);
      return fallback;
    }
    return n;
  };
  const state = (params.get("state") ?? "").trim().toUpperCase();
  if (state && !/^[A-Z]{2}$/.test(state)) errors.push("state must be a two-letter code, like NY");
  const query: Query = {
    q: (params.get("q") ?? "").trim().slice(0, 200),
    status: oneOf("status", STATUSES), level: oneOf("level", LEVELS), state,
    source: (params.get("source") ?? "").trim(), agency: (params.get("agency") ?? "").trim(),
    sort: (oneOf("sort", SORTS) || "cost") as Query["sort"],
    limit: int("limit", defaultLimit, 1, 500), offset: int("offset", 0, 0, 1_000_000),
  };
  return { query, errors };
}

export function filterProjects(all: Project[], query: Query, skip: (keyof Query)[] = []): Project[] {
  const words = query.q.toLowerCase().split(/\s+/).filter(Boolean);
  const match = (key: "status" | "level" | "state" | "source" | "agency", p: Project) =>
    skip.includes(key) || !query[key] || p[key] === query[key];
  const found = all.filter((p) => {
    if (!(["status", "level", "state", "source", "agency"] as const).every((k) => match(k, p))) return false;
    if (!words.length) return true;
    const text = [p.name, p.description, p.agency, p.sponsor, p.location, p.state, ...p.contractors.map((c) => c.name)]
      .join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const value: Record<string, (p: Project) => number | null> = {
    cost: (p) => p.cost.current, cost_change: (p) => p.costChangePct, delay: (p) => p.delayDays,
  };
  return found.sort((a, b) => {
    if (query.sort === "name") return a.name.localeCompare(b.name);
    const get = value[query.sort];
    return (get(b) ?? -Infinity) - (get(a) ?? -Infinity) || a.name.localeCompare(b.name);
  });
}

export function toCsv(projects: Project[]): string {
  const cols: [string, (p: Project) => unknown][] = [
    ["id", (p) => p.id], ["name", (p) => p.name], ["level", (p) => p.level], ["status", (p) => p.status],
    ["state", (p) => p.state], ["location", (p) => p.location], ["agency", (p) => p.agency], ["sponsor", (p) => p.sponsor],
    ["contractors", (p) => p.contractors.map((c) => c.name).join("; ")],
    ["cost_original", (p) => p.cost.original], ["cost_current", (p) => p.cost.current], ["cost_spent", (p) => p.cost.spent],
    ["cost_change_pct", (p) => p.costChangePct], ["cost_basis", (p) => p.cost.basis],
    ["finish_original", (p) => p.schedule.original], ["finish_current", (p) => p.schedule.current],
    ["finish_actual", (p) => p.schedule.actual], ["delay_days", (p) => p.delayDays], ["schedule_basis", (p) => p.schedule.basis],
    ["stage", (p) => p.stageLabel], ["source", (p) => p.source], ["source_url", (p) => p.sourceUrl], ["as_of", (p) => p.asOf],
  ];
  const cell = (v: unknown) => {
    if (v === null || v === undefined) return "";
    let s = String(v);
    if (typeof v === "string" && /^[=+\-@\t]/.test(s)) s = "'" + s; // stop spreadsheets running it as a formula
    return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return [cols.map(([n]) => n).join(","), ...projects.map((p) => cols.map(([, f]) => cell(f(p))).join(","))].join("\r\n") + "\r\n";
}
