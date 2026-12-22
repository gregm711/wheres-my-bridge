import type { Project } from "./types";

/** Growth we treat as normal once a budget or date is set. The Energy Department asks its own projects to stay within 10% of the original cost and schedule (Order 413.3C). */
export const ALLOWANCE = 1.1;
const DAY = 86_400_000, at = (s: string) => Date.parse(s + "T00:00:00Z");

export type Promise_ = {
  /** 100 means it cost no more than promised, with a 10% allowance. 50 means it cost twice that. */
  cost: number | null;
  /** The same for time: allowed duration against actual or forecast duration. */
  time: number | null;
  /** Average of whichever of the two can be judged. */
  score: number | null;
};

export function promise(p: Project, today: string): Promise_ {
  const { original, current } = p.cost, s = p.schedule;
  const cost = original && current && p.costChangePct !== null ? Math.min(100, ((original * ALLOWANCE) / current) * 100) : null;
  let time: number | null = null;
  let end = s.actual ?? s.current;
  // A passed date with no completion means it's at least this late.
  if (end && p.flags.includes("date_passed")) { const seen = p.asOf < today ? p.asOf : today; if (seen > end) end = seen; }
  if (s.start && s.original && end) {
    const planned = (at(s.original) - at(s.start)) / DAY, taken = (at(end) - at(s.start)) / DAY;
    if (planned >= 90 && taken > 0) time = Math.min(100, ((planned * ALLOWANCE) / taken) * 100);
  }
  const parts = [cost, time].filter((x) => x !== null);
  return { cost, time, score: parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : null };
}

/** Roll projects up by dollars, so a $5B project counts for more than a $50M one. */
export function rollup(projects: Project[], today: string) {
  const mean = (k: keyof Promise_) => {
    let sum = 0, weight = 0, n = 0;
    for (const p of projects) { const v = promise(p, today)[k], w = p.cost.current ?? p.cost.original ?? 0; if (v !== null && w > 0) { sum += v * w; weight += w; n++; } }
    return { value: weight ? sum / weight : null, n, dollars: weight };
  };
  return { cost: mean("cost"), time: mean("time"), score: mean("score") };
}

export type Verdict = "good" | "fair" | "poor" | "bad";
/** Fixed cutoffs, the same everywhere, so being the best of a bad group never earns a good grade. */
export const verdict = (n: number): Verdict => (Math.round(n) >= 90 ? "good" : Math.round(n) >= 70 ? "fair" : Math.round(n) >= 50 ? "poor" : "bad");
export const VERDICT_TEXT: Record<Verdict, string> = { good: "Reasonable", fair: "A bit off", poor: "Poor", bad: "Very poor" };
export const PROMISE_TEXT: Record<Verdict, string> = { good: "Close to plan", fair: "A bit off plan", poor: "Far off plan", bad: "Very far off plan" };
