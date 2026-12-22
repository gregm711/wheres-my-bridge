import Link from "next/link";
import { Badge } from "./badge";
import { Bars } from "./bars";
import type { Bar } from "./bars";
import { Grade } from "./dollar";
import { Scatter } from "./scatter";
import type { League, Team } from "@/lib/value";
import { cents, headline, ofEach, versus } from "@/lib/words";

export const teamHref = (l: { key: string }, t: { id: string }) => `/value/${l.key}/${t.id}`;
export const Mark = ({ t }: { t: Team }) => (t.cents === null ? <span className="fine">Not graded</span> : <Grade cents={t.cents} />);

function ticks(lo: number, hi: number, log?: boolean): number[] {
  if (log) {
    const all: number[] = [], wide = Math.log10(hi / lo);
    for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) for (const m of wide > 3 ? [1] : [1, 2, 5]) all.push(m * 10 ** e);
    return all.filter((v) => v >= lo && v <= hi);
  }
  const raw = (hi - lo) / 6, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toPrecision(12));
  return out;
}
const range = (vs: number[], log?: boolean, lo?: number, hi?: number): [number, number] => {
  const a = Math.min(...vs), b = Math.max(...vs);
  if (log) { const k = (b / a) ** 0.05; return [a / k, b * k]; }
  const pad = (b - a) * 0.07; return [lo ?? a - pad, hi ?? b + pad];
};

export function LeagueScatter({ l, focus }: { l: League; focus?: string }) {
  const xs = l.teams.map((t) => t.x), ys = l.teams.map((t) => t.y);
  if (l.key === "state-bridges") ys.push(88);
  if (l.key === "federal-payments") ys.push(88);
  const xRange = range(xs, l.logX), yRange = range(ys, l.logY, l.yMin, l.yMax), good = l.mode === "standard";
  return <Scatter
    dots={l.teams.map((t) => ({ id: t.id, name: t.name, label: t.label, x: t.x, y: t.y, xText: `${l.xAxis.fmt(t.x)} ${l.xAxis.unit}`, yText: `${l.yAxis.fmt(t.y)} ${l.yAxis.unit}`, extra: t.cents === null ? `${versus(t.versusTrend!)} for the budget` : `${cents(t.cents)} ${ofEach(l)}`, img: t.art.src, flag: t.art.flag, warn: !!t.capped, color: t.art.color, href: teamHref(l, t) }))}
    xTicks={ticks(xRange[0], xRange[1], l.logX).map((at) => ({ at, text: l.xAxis.fmt(at).replace(/\.0+(?=\D|$)/, "") }))} yTicks={ticks(yRange[0], yRange[1], l.logY).filter((v) => l.yMin === undefined || (v >= 0 && v <= 100)).map((at) => ({ at, text: l.yAxis.fmt(at).replace(/\.0+(?=\D|$)/, "") }))}
    xRange={xRange} yRange={yRange} logX={l.logX} logY={l.logY} focus={focus} line={l.line} lineText={l.lineText} shade={good} goodText={l.priceLabel ? undefined : ["Within the limit", "Over the limit"]} xLabel={l.xAxis.label} yLabel={l.yAxis.label} />;
}

type Kind = "value" | "x" | "y";
export function LeagueBars({ l, kind, ends }: { l: League; kind: Kind; ends?: number }) {
  const get = (t: Team) => (kind === "value" ? (t.cents ?? t.versusTrend! * 100) : t[kind]);
  const fmt = (t: Team) => (kind === "value" ? (t.cents === null ? `${t.versusTrend!.toFixed(1)}x` : cents(t.cents)) : (kind === "x" ? l.xAxis : l.yAxis).fmt(get(t)));
  const all: Bar[] = [...l.teams].sort((a, b) => (kind === "x" ? get(a) - get(b) : get(b) - get(a))).map((t) => ({ id: t.id, label: t.label, n: get(t), text: fmt(t), art: t.art, href: teamHref(l, t) }));
  const mark = kind === "value" && (l.priceLabel || l.mode === "trend") ? { at: 100, text: l.mode === "standard" ? "Reasonable" : "Typical" } : undefined;
  if (!ends || all.length <= ends * 2 + 1) return <Bars bars={all} dense={!ends} mark={mark} />;
  return <Bars bars={[...all.slice(0, ends), ...all.slice(-ends)]} gap={{ after: ends, text: `${all.length - ends * 2} more` }} mark={mark} />;
}

export function Trio({ l }: { l: League }) {
  return <div className="trio">
    <section className="box"><h2><span className="sq" style={{ background: "#7c4dff" }} />{l.priceLabel ? "What $1 buys" : "Paid correctly"}</h2><p className="sub">{l.standard}{l.priceLabel && ". $1.00 is reasonable"}</p><LeagueBars l={l} kind="value" ends={4} /></section>
    <section className="box"><h2><span className="sq" style={{ background: "#f4d93f" }} />{l.yAxis.short}</h2><p className="sub">{l.yAxis.label}</p><LeagueBars l={l} kind="y" ends={4} /></section>
    <section className="box"><h2><span className="sq" style={{ background: "#e87f45" }} />{l.xAxis.short}</h2><p className="sub">{l.xAxis.label}</p><LeagueBars l={l} kind="x" ends={4} /></section>
  </div>;
}

const why = (l: League, t: Team) => (t.actual !== null ? `${l.priceFmt!(t.actual)} ${l.priceUnit}. Reasonable: ${l.priceFmt!(t.fair!)}` : `${l.yAxis.fmt(t.y)} ${l.yAxis.unit}, ${l.xAxis.fmt(t.x)} ${l.xAxis.unit}`);
export const TeamList = ({ l, teams, title, sub }: { l: League; teams: Team[]; title: string; sub?: string }) => (
  <section className="box"><h3>{title}</h3>{sub && <p className="sub">{sub}</p>}<ol>{teams.map((t) => <li key={t.id}><Badge art={t.art} size={34} /><div><Link href={teamHref(l, t)} prefetch={false}>{t.name}</Link><small>{why(l, t)}</small></div><span className="end"><b>{headline(t)}</b>{t.cents !== null && <Mark t={t} />}</span></li>)}</ol></section>
);
export function Podium({ l, n = 5 }: { l: League; n?: number }) {
  const top = l.teams.slice(0, n), low = l.teams.slice(-n).reverse();
  if (l.mode === "trend") return <div className="podium"><TeamList l={l} teams={top} title="Furthest above typical" /><TeamList l={l} teams={low} title="Furthest below typical" /></div>;
  if (!l.priceLabel) return <div className="podium"><TeamList l={l} teams={top} title="Fewest mistakes" /><TeamList l={l} teams={low} title="Most mistakes" /></div>;
  // Leading a weak group isn't the same as doing well, so say which it is.
  const ok = l.reasonable;
  return <div className="podium"><TeamList l={l} teams={top} title={ok >= n ? "Most with the least" : "Best of a poor group"} sub={ok >= n ? undefined : ok ? `Only ${ok} of ${l.teams.length} reach a reasonable cost` : "None of them reaches a reasonable cost"} /><TeamList l={l} teams={low} title="Least with the most" /></div>;
}

/** The same price, abroad. The American bar is every system in the league added together. */
export function Abroad({ l }: { l: League }) {
  if (!l.peers.length || !l.priceFmt) return null;
  const spent = l.teams.reduce((s, t) => s + t.spent, 0), units = l.teams.reduce((s, t) => s + t.spent / t.actual!, 0);
  const rows = [...l.peers.map((p) => ({ ...p, us: false })), { name: "United States", country: `All ${l.teams.length} ${l.noun} here`, iso2: "us", price: spent / units, sourceUrl: "", year: l.year, tunnelShare: null, us: true }].sort((a, b) => a.price - b.price);
  const max = rows[rows.length - 1].price;
  return <div className="frame"><div className="frame-in"><h3>How other countries do</h3><p className="sub">{l.priceLabel}. Foreign prices are in 2025 dollars, adjusted for what money buys there.{l.key === "rail-building" && " These are a few named projects, and most don't say how much is tunnel, so treat them as examples."}</p>
    <ol className="abroad">{rows.map((r) => <li key={r.name} className={r.us ? "us" : ""}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/art/countries/${r.iso2}.svg`} alt="" width="30" height="22" /><span>{r.us ? r.name : <a href={r.sourceUrl}>{r.name}</a>}<small>{r.country}</small></span><i style={{ width: `${(r.price / max) * 100}%` }} /><b>{l.priceFmt!(r.price)}</b></li>)}</ol></div></div>;
}
