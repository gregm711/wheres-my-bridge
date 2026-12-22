import raw from "@/data/public-private.json";

type Side = { label: string; value: number; year: string; n?: number | null };
export type Comparison = { key: string; title: string; level: string; unit: string; prefix: string; suffix: string; better: "lower" | "higher"; public: Side; private: Side; quality: { measure: string; public: number; private: number; better: string; unit: string } | null; winner: "public" | "private" | "tie" | "unclear"; summary: string; fairness: string; working: string; sources: { name: string; url: string }[]; confidence: "high" | "medium" | "low" };
export const comparisons = (raw as unknown as { comparisons: Comparison[] }).comparisons;

const amount = (n: number, c: Comparison) => `${c.prefix}${n.toLocaleString("en-US", { minimumFractionDigits: c.prefix && n < 100 ? 2 : 0, maximumFractionDigits: n >= 1000 ? 0 : 2 })}${c.suffix}`;
const WIN = { public: "Public wins", private: "Private wins", tie: "About even", unclear: "No clear winner" };

export function Versus({ c }: { c: Comparison }) {
  const max = Math.max(c.public.value, c.private.value);
  return <article className="box vs" id={c.key}><h3>{c.title}</h3>
    {(["public", "private"] as const).map((k) => <div key={k} className={`side ${k}`}><span>{c[k].label}</span><b>{amount(c[k].value, c)}</b><i style={{ width: `${(c[k].value / max) * 100}%` }} /></div>)}
    <p className="sub">{c.unit[0].toUpperCase() + c.unit.slice(1)}, {c.public.year}. {c.better === "lower" ? "Lower" : "Higher"} is better.</p>
    <p className={`won w-${c.winner}`}>{WIN[c.winner]}</p><p>{c.summary}</p>
    {c.quality && <p className="sub"><b>{c.quality.measure}:</b> {c.quality.public} public, {c.quality.private} private, {c.quality.unit}. {c.quality.better === "lower" ? "Lower" : "Higher"} is better.</p>}
    <details><summary>Is that fair?</summary><p className="sub">{c.fairness}</p><p className="sub">{c.working}</p><p className="sub">{c.sources.map((s) => <a key={s.url + s.name} href={s.url} style={{ marginRight: 12 }}>{s.name}</a>)}</p></details>
  </article>;
}
