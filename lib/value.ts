import raw from "../data/value.json" with { type: "json" };
import { artFor } from "./art.ts";
import type { Art } from "./art.ts";
import { powerFit } from "./math.ts";
import type { Level } from "./types";
import { LEAGUE_CONFIG } from "./value-config.ts";
import type { LeagueConfig } from "./value-config.ts";

export type Metrics = Record<string, number | null | undefined>;
export type RawTeam = { name: string; state?: string | null; city?: string | null; parent?: string | null; group?: string | null; mode?: string | null; alignment?: string | null; projectId?: string | null; flags?: string[]; metrics: Metrics; sourceUrls: string[] };
export type RawLeague = { key: string; level: Level; year: string; teams: RawTeam[]; sources: { name: string; url: string; year?: string }[]; notes: string[] };
export type Team = RawTeam & {
  id: string; label: string; art: Art; x: number; y: number;
  /** Cents of reasonable value for each dollar spent, against an outside standard. Null when a league has no fair standard. */
  cents: number | null; actual: number | null; fair: number | null; capped: string | null;
  /** Leagues without a standard: result against what others of the same size get, 1 = typical. */
  versusTrend: number | null; spent: number; rank: number;
};
/** A system in another country, drawn for comparison and never ranked. */
export type Peer = { name: string; country: string; iso2: string; year: string; basis: string; sourceUrl: string; price: number; tunnelShare: number | null };
export type League = Omit<LeagueConfig, "worth" | "price" | "cap" | "x" | "y" | "keep" | "pool" | "label" | "spent" | "line"> & {
  year: string; teams: Team[]; left: string[]; sources: RawLeague["sources"]; notes: string[];
  /** Cents for the whole league by dollars. Each team tops out at 100, so one thrifty team can't hide another's waste. */
  cents: number | null; reasonable: number; line: [number, number][]; peers: Peer[];
};

export const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function score(cfg: LeagueConfig, src: RawLeague): League {
  const usable = src.teams.flatMap((t) => {
    if (cfg.keep && !cfg.keep(t)) return [];
    const x = cfg.x(t), y = cfg.y(t), spent = cfg.spent(t);
    return [x, y, spent].every((v) => v !== null && v !== undefined && Number.isFinite(v)) && x! > 0 && spent! > 0 ? [{ t, x: x!, y: y!, spent: spent! }] : [];
  });
  let line: [number, number][] = [], trend: ((x: number) => number) | null = null;
  if (cfg.mode === "trend") {
    trend = powerFit(usable.map((u) => [u.x, u.y]));
    const lo = Math.min(...usable.map((u) => u.x)) / 1.5, hi = Math.max(...usable.map((u) => u.x)) * 1.5;
    line = [[lo, trend(lo)], [hi, trend(hi)]];
  } else line = cfg.line?.(usable.map((u) => u.x)) ?? [];
  const names = new Map<string, number>();
  const teams: Team[] = usable.map(({ t, x, y, spent }) => {
    const base = slug(t.name), seen = names.get(base) ?? 0;
    names.set(base, seen + 1);
    const price = cfg.price?.(t) ?? null, raw = cfg.mode !== "standard" ? null : price ? (price.fair / price.actual) * 100 : cfg.worth!(t);
    const cap = raw === null ? null : cfg.cap?.(t) ?? null;
    return { ...t, id: seen ? `${base}-${seen + 1}` : base, label: cfg.label?.(t) ?? t.name, art: artFor(cfg.artBy === "state" ? null : cfg.artBy === "parent" ? t.parent ?? t.name : t.name, t.state),
      x, y, spent, cents: raw === null ? null : Math.min(raw, cap?.max ?? Infinity), actual: price?.actual ?? null, fair: price?.fair ?? null, capped: cap?.why ?? null, versusTrend: trend ? y / trend(x) : null, rank: 0 };
  });
  const by = (t: Team) => t.cents ?? t.versusTrend!;
  teams.sort((a, b) => by(b) - by(a) || a.name.localeCompare(b.name));
  teams.forEach((t, i) => { t.rank = i && Math.abs(by(teams[i - 1]) - by(t)) < 1e-9 ? teams[i - 1].rank : i + 1; });
  const total = teams.reduce((s, t) => s + t.spent, 0), used = new Set(usable.map((u) => u.t));
  const { peers: _r, worth: _w, price: _p, cap: _c, pool: _o, label: _b, x: _x, y: _y, keep: _k, spent: _s, line: _l, ...rest } = cfg;
  return { ...rest, year: src.year, teams, line, peers: cfg.peers ?? [], left: src.teams.filter((t) => !used.has(t) && (!cfg.pool || cfg.pool(t))).map((t) => t.name), sources: src.sources, notes: src.notes,
    cents: cfg.mode === "standard" ? teams.reduce((s, t) => s + Math.min(100, t.cents!) * t.spent, 0) / total : null, reasonable: teams.filter((t) => t.cents !== null && Math.round(t.cents) >= 90).length };
}

const data = raw as unknown as { generatedAt: string; leagues: Record<string, RawLeague> };
export const valueLeagues: League[] = LEAGUE_CONFIG.flatMap((c) => (data.leagues[c.source] ? [score(c, data.leagues[c.source])] : []));
export const getLeague = (key: string) => valueLeagues.find((l) => l.key === key);
/** For a project whose price per mile we can judge. */
export const priceFor = (projectId: string) => { for (const l of valueLeagues) { const t = l.teams.find((x) => x.projectId === projectId && x.cents !== null); if (t) return { l, t }; } return null; };
