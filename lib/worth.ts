import evidenceRaw from "../data/evidence.json" with { type: "json" };
import returnsRaw from "../data/returns.json" with { type: "json" };
import worthRaw from "../data/worth.json" with { type: "json" };

export type Return = { id: string; name: string; area: string; what: string; measure: "mvpf" | "benefit-cost" | "revenue-per-dollar"; value: number | null; low: number | null; high: number | null; paysForItself: boolean; unclear: boolean; year: number | null; sourceName: string; sourceUrl: string; caveat: string };
type Points = [number, number][];
type Scores = { science: number; reading: number; math: number };
/** School spending and test scores, collected by hand from the OECD. */
export const schools = evidenceRaw.schools as unknown as { year: number; note: string; values: Record<string, [number, number]>; sourceName: string; sourceUrl: string; scores: { US: Scores; OECD: Scores }; scoresUrl: string };
export const returns = returnsRaw as unknown as Return[];
export const worth = worthRaw as unknown as { generatedAt: string; budget: Record<string, Points>; countries: Record<string, [string, string]>; oecd: string[]; indicators: Record<string, { name: string; url: string; values: Record<string, Points> }> };

const total = worth.budget.Total[worth.budget.Total.length - 1];
export const budgetYear = total[0];
/** How well anyone can tell whether an area pays off. This grades the evidence, never the spending. */
export type Proof = "yes" | "some" | "no" | "na";
export const PROOF_TEXT: Record<Proof, string> = { yes: "Measured", some: "Partly", no: "No study found", na: "Keeps a promise" };
const AREAS: [string, string, Proof, string][] = [
  ["Social Security", "Social Security", "na", "It's a pension. The fair test is whether the right people get the right check, and nearly all do."],
  ["Medicare", "Medicare", "some", "Studies of health insurance for adults find about 89¢ of value per $1. Americans pay more for care than anyone and die younger than most of the rich world."],
  ["Net Interest", "Interest on the debt", "na", "It pays for past borrowing. It buys nothing new, and skipping it isn't an option."],
  ["Health", "Medicaid and other health", "yes", "In the studies we found, covering children paid for itself. Covering adults returned about 89¢ per $1."],
  ["National Defense", "Defense", "no", "We found no credible study that puts a return on military spending as a whole."],
  ["Income Security", "Safety net", "yes", "Most programs for adults return 61¢ to $1.12 per $1. Their job is moving money to people who need it, so about $1 is what you'd expect."],
  ["Veterans Benefits and Services", "Veterans", "na", "Mostly pay and care promised for past service."],
  ["Transportation", "Transportation", "some", "A federal model says well-chosen highway work returns $2.15 per $1. Real projects aren't always well chosen."],
  ["Education, Training, Employment, and Social Services", "Education and training", "yes", "Preschool and aid for young students did well. Job training mostly didn't."],
];
export const areas = AREAS.map(([key, name, proof, text]) => {
  const points = worth.budget[key], p = points[points.length - 1];
  return { key, name, proof, text, usd: p[1], share: (p[1] / total[1]) * 100 };
}).sort((a, b) => b.usd - a.usd);

const last = (key: string, c: string) => { const p = worth.indicators[key].values[c]; return p ? p[p.length - 1] : undefined; };
export const latest = (key: string, c: string) => last(key, c)?.[1] ?? null;
/** Rich countries with both numbers from recent years. */
export const pairs = (x: string, y: string, since = 2021) => worth.oecd.flatMap((c) => {
  const a = last(x, c), b = last(y, c);
  return a && b && a[0] >= since && b[0] >= since ? [{ code: c, name: worth.countries[c][0], x: a[1], y: b[1], xYear: a[0], yYear: b[0] }] : [];
});
/** Lines for a chart. The middle country is the median of rich countries, in years when nearly all of them have a figure. */
export function lines(key: string) {
  const v = worth.indicators[key].values, by = new Map<number, number[]>();
  const series = Object.entries(v).filter(([c]) => c !== "USA").map(([c, points]) => ({ id: c, label: worth.countries[c][0], points }));
  for (const c of worth.oecd) if (c !== "USA") for (const [y, n] of v[c] ?? []) by.set(y, [...(by.get(y) ?? []), n]);
  const mid: Points = [...by].filter(([, n]) => n.length >= 30).sort((a, b) => a[0] - b[0]).map(([y, n]) => {
    const s = [...n].sort((a, b) => a - b), h = s.length >> 1;
    return [y, +(s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2).toFixed(3)];
  });
  return { total: { id: "USA", label: "United States", points: v.USA }, series: [{ id: "mid", label: "Middle rich country", points: mid }, ...series], source: { name: "World Bank", url: worth.indicators[key].url } };
}
