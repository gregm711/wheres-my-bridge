import raw from "../data/art.json" with { type: "json" };

export type Credit = { file: string; title: string; author: string | null; license: string; licenseUrl: string | null; page: string; color?: string };
export type Art = { src: string | null; flag: boolean; color: string; initials: string };
export const credits = raw as unknown as Record<"flags" | "teams" | "photos", Record<string, Credit>>;

/** Agency name to emblem key in ingest/art.manifest.json. */
const TEAMS: [RegExp, string][] = [
  [/department of the army/i, "army"], [/department of the navy/i, "navy"], [/department of the air force/i, "airforce"], [/coast guard/i, "uscg"],
  [/customs and border/i, "cbp"], [/department of state/i, "state"], [/public buildings|general services/i, "gsa"], [/national institutes of health/i, "nih"],
  [/veterans affairs/i, "va"], [/treasury|departmental offices/i, "treasury"], [/department of defense|department of war/i, "defense"], [/department of commerce/i, "commerce"],
  [/department of energy|national nuclear/i, "energy"], [/department of justice/i, "justice"], [/department of agriculture/i, "agriculture"], [/department of the interior/i, "interior"],
  [/homeland security/i, "homeland"], [/health and human/i, "hhs"], [/department of education/i, "education"], [/department of labor/i, "labor"], [/housing and urban/i, "hud"],
  [/social security/i, "ssa"], [/aeronautics and space|\bNASA\b/i, "nasa"], [/environmental protection agency/i, "epa"], [/small business admin/i, "sba"], [/personnel management/i, "opm"],
  [/national park/i, "nps"], [/federal highway|federal transit|federal aviation|^(u\.?s\.? )?department of transportation/i, "transportation"],
  [/^nyc |new york city/i, "nyc"], [/^san francisco/i, "sf"], [/^metropolitan transportation authority/i, "mta"],
];
const PALETTE = ["#7c4dff", "#f2a33a", "#e0683c", "#2f7df6", "#4aa564", "#c4456b", "#1f9aa8", "#8a6fd1"];
const tint = (s: string) => PALETTE[[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % PALETTE.length];
const initials = (s: string) => s.replace(/\(.*?\)|^(U\.S\.|US|NYC|Department of( the)?|San Francisco)\s+/g, "").split(/[\s-]+/).filter((w) => /^[A-Z0-9]/.test(w)).slice(0, 2).map((w) => w[0]).join("") || s.slice(0, 2);

export function artFor(name: string | null, state?: string | null): Art {
  const n = name ?? state ?? "?";
  const key = TEAMS.find(([re]) => re.test(n))?.[1];
  const hit = key ? credits.teams[key] ?? credits.flags[key] : state ? credits.flags[state.toLowerCase()] : undefined;
  return { src: hit?.file ?? null, flag: !!hit && hit.file.includes("/flags/"), color: hit?.color ?? tint(n), initials: initials(n) };
}
export const photoFor = (id: string): Credit | null => credits.photos[id] ?? null;
