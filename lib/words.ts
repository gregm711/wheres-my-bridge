import type { League, Team } from "./value.ts";

export const cents = (n: number) => (Math.round(n) >= 100 ? `$${(n / 100).toFixed(2)}` : `${Math.round(n)}¢`);
/** Better or worse than others with the same budget. Never worded as good or bad. */
export const versus = (r: number) => { const p = Math.round((r - 1) * 100); return p === 0 ? "typical" : p >= 200 ? `${r.toFixed(1)}x typical` : `${Math.abs(p)}% ${p > 0 ? "more" : "fewer"}`; };
/** What the cents mean in this league. */
export const ofEach = (l: League) => (l.priceLabel ? "of value for each $1 spent" : "of each $1 paid correctly");
export const headline = (t: Team) => (t.cents === null ? versus(t.versusTrend!) : cents(t.cents));
export const versusLine = (l: League, t: Team) => { const v = versus(t.versusTrend!), y = l.yAxis.short.toLowerCase(); return v === "typical" ? `Typical ${y} for its budget` : v.endsWith("typical") ? `${v.replace("x typical", " times")} the usual ${y} for its budget` : `${v} ${y} than usual for its budget`; };
export const shareText = (l: League, t: Team) => (t.cents === null ? `${t.name}: ${versusLine(l, t).toLowerCase()}.` : `${t.name} gets ${cents(t.cents)} ${ofEach(l)} on ${l.title.toLowerCase()}.`);
