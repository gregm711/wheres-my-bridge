import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/badge";
import { Dollar } from "@/components/dollar";
import { Header } from "@/components/header";
import { Lines } from "@/components/lines";
import { Share } from "@/components/share";
import { LeagueScatter, Mark, TeamList, teamHref } from "@/components/league";
import { Card } from "@/components/ui";
import { getProject, projects } from "@/lib/data";
import { SITE } from "@/lib/site";
import { trendFor } from "@/lib/trends";
import { getLeague, valueLeagues } from "@/lib/value";
import { cents, headline, ofEach, shareText, versusLine } from "@/lib/words";

type Props = { params: Promise<{ league: string; team: string }> };
const load = async (params: Props["params"]) => { const { league, team } = await params, l = getLeague(league), t = l?.teams.find((x) => x.id === team); return l && t ? { l, t } : null; };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const f = await load(params);
  if (!f) return {};
  const { l, t } = f;
  return { title: `${t.name}: ${l.title}`, description: t.cents === null ? `${versusLine(l, t)}.` : `${cents(t.cents)} ${ofEach(l)}. Ranked ${t.rank} of ${l.teams.length}.` };
}

/** Federal quality marks, in words. */
const WORDS: Record<string, string> = { unlinked_passenger_trips: "ride count", passenger_miles: "passenger miles" };
const plain = (x: string) => { const m = /^FTA marks (\w+) as (\w)/.exec(x); return m ? `Federal reviewers ${m[2] === "Q" ? "question" : "waived a requirement for"} this agency's ${WORDS[m[1]] ?? m[1].replace(/_/g, " ")}.` : x; };

export default async function Page({ params }: Props) {
  const f = await load(params);
  if (!f) notFound();
  const past = trendFor(f.l, f.t);
  const { l, t } = f, i = l.teams.indexOf(t), from = Math.max(0, Math.min(i - 2, l.teams.length - 5)), near = l.teams.slice(from, from + 5);
  const also = valueLeagues.flatMap((x) => x.key === l.key ? [] : x.teams.filter((o) => (l.artBy === "state" ? x.artBy === "state" && x.level === l.level && o.state === t.state : o.name === t.name)).map((o) => ({ x, o })));
  const own = t.projectId ? getProject(t.projectId) : undefined;
  const mine = own ? [own] : projects.filter((p) => (l.level === "state" ? p.state === t.state && p.level === "state" : l.level === "federal" && !!t.parent && p.agency === t.parent)).sort((a, b) => (b.cost.current ?? 0) - (a.cost.current ?? 0)).slice(0, 4);
  const extra = t.actual !== null && t.cents !== null && t.cents < 100 ? (1 - t.fair! / t.actual) * t.spent : 0;
  const tiles: [string, string, string][] = [
    ...(t.actual !== null ? [[l.priceLabel!, l.priceFmt!(t.actual), `Reasonable: ${l.priceFmt!(t.fair!)}`] as [string, string, string]] : []),
    [l.yAxis.short, l.yAxis.fmt(t.y), l.yAxis.label], ...(t.x === t.actual ? [] : [[l.xAxis.short, l.xAxis.fmt(t.x), l.xAxis.label] as [string, string, string]]),
    ["Rank", `${t.rank} of ${l.teams.length}`, t.cents === null ? "Against what's typical for the budget" : `${l.reasonable} of them are reasonable`]];
  return <><Header /><main id="main" className="wrap">
    <div className="team-head"><Badge art={t.art} size={104} /><div><p className="sub"><Link href={`/value/${l.key}`}>{l.title}</Link>, {l.year}</p><h1>{t.name}</h1><Share text={shareText(l, t)} url={`${SITE}${teamHref(l, t)}`} /></div></div>
    {t.cents !== null ? <div className="buy"><Dollar cents={t.cents} id="me" /><div><p className="buy-big">{headline(t)}</p><p style={{ fontSize: 20 }}>{ofEach(l)}</p><p style={{ marginTop: 10 }}><Mark t={t} /></p>{t.capped && <p className="sub">Marked down. {t.capped}</p>}{extra > 1e6 && l.key !== "state-bridges" && <p className="sub">At the price we call reasonable, the same work would cost about ${extra >= 1e9 ? `${(extra / 1e9).toFixed(1)}B` : `${Math.round(extra / 1e6)}M`} less{l.key === "rail-building" ? "" : " a year"}.</p>}</div></div>
      : <p className="buy-line"><b>{versusLine(l, t)}.</b> {l.standard}.</p>}
    <div className="kpis">{tiles.map(([k, v, s]) => <div key={k} className="box">{k}<b>{v}</b><p className="sub">{s}</p></div>)}</div>
    <div className="frame"><div className="frame-in"><h3>Against everyone else</h3><p className="sub">{l.standard}.</p><LeagueScatter l={l} focus={t.id} /></div></div>
    {past && <div className="frame"><div className="frame-in"><Lines {...past} add="Compare with" /></div></div>}
    <div className="podium"><TeamList l={l} teams={near} title="Closest in the ranking" />
      <section className="box"><h3>The numbers</h3><div className="dates" style={{ marginTop: 14 }}>{l.extra.map((e) => <div key={e.label}><span>{e.label}</span><b>{e.get(t.metrics) ?? "Not published"}</b></div>)}</div>
        {t.flags?.map((x) => <p key={x} className="fine">{plain(x)}</p>)}
        {t.sourceUrls.length > 0 && <p className="fine">{t.sourceUrls.slice(0, 5).map((u, n) => <a key={u} href={u} style={{ marginRight: 14 }}>Source {n + 1}</a>)}</p>}
        {also.length > 0 && <><h3 style={{ marginTop: 22 }}>Also measured</h3><ul className="chips">{also.map(({ x, o }) => <li key={x.key + o.id}><Link href={teamHref(x, o)}>{x.tab}: {headline(o)}</Link></li>)}</ul></>}</section></div>
    {mine.length > 0 && <><h2 style={{ margin: "56px 0 18px", fontSize: 34 }}>{own ? "Track this project" : "Biggest projects we track"}</h2><ul className="cards">{mine.map((p) => <Card key={p.id} p={p} />)}</ul></>}
  </main></>;
}
