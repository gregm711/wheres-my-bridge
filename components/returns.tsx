import type { Return } from "@/lib/worth";

const say = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n) >= 10 ? Math.abs(n).toFixed(0) : Math.abs(n).toFixed(2)}`;
const word = (r: Return) => (r.unclear ? "Can't tell" : r.paysForItself ? "Paid for itself" : say(r.value!));
const ranged = (r: Return) => !r.unclear && !r.paysForItself && r.low !== null && r.high !== null;

/** What came back for each dollar. The dashed line is $1, and the thin line is the range of likely answers. */
export function ReturnBars({ rows, max }: { rows: Return[]; max: number }) {
  const min = Math.min(0, ...rows.map((r) => r.value ?? 0));
  const X = (n: number) => ((Math.max(min, Math.min(max, n)) - min) / (max - min)) * 100;
  const rank = (r: Return) => (r.unclear ? -1e9 : r.paysForItself ? 1e9 : r.value!);
  return <ol className="returns">{[...rows].sort((a, b) => rank(b) - rank(a)).map((r) => {
    const v = r.paysForItself ? max : r.value ?? 0, kind = v >= 1 ? "up" : v >= 0 ? "low" : "neg", from = X(Math.min(0, v));
    return <li key={r.id}><details><summary>
      <span className="name">{r.name}<small>{r.what}</small></span>
      <span className="track"><u style={{ left: `${X(1)}%` }} />
        {!r.unclear && <i className={`${kind} ${v > max || r.paysForItself ? "over" : ""}`} style={{ left: `${from}%`, width: `${Math.max(0.6, X(Math.max(0, v)) - from)}%` }} />}
        {ranged(r) && <s style={{ left: `${X(r.low!)}%`, width: `${X(r.high!) - X(r.low!)}%` }} />}</span>
      <b>{word(r)}</b></summary>
      <p className="fine">{r.caveat} {ranged(r) && `Likely range: ${say(r.low!)} to ${say(r.high!)}. `}<a href={r.sourceUrl}>{r.sourceName}</a>{r.year && `, ${r.year}`}</p>
    </details></li>;
  })}</ol>;
}
