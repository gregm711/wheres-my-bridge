import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/badge";
import { Dollar, Grade } from "@/components/dollar";
import { Header } from "@/components/header";
import { Lines } from "@/components/lines";
import { Share } from "@/components/share";
import { Abroad, LeagueBars, LeagueScatter, Mark, Podium, teamHref } from "@/components/league";
import { SITE } from "@/lib/site";
import { trendFor } from "@/lib/trends";
import { getLeague, valueLeagues } from "@/lib/value";
import { cents, headline, ofEach } from "@/lib/words";

type Props = { params: Promise<{ league: string }> };
export const generateStaticParams = () => valueLeagues.map((l) => ({ league: l.key }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = getLeague((await params).league);
  return l ? { title: l.ask, description: l.about } : {};
}

export default async function Page({ params }: Props) {
  const l = getLeague((await params).league);
  if (!l) notFound();
  const past = trendFor(l);
  const good = l.mode === "standard", capped = l.teams.some((t) => t.capped);
  return <><Header /><main id="main" className="wrap">
    <div className="hero"><div><h1>{l.ask}</h1><p>{l.about}</p><Share text={l.cents === null ? l.ask : `${l.ask} ${l.title}: ${cents(l.cents)} ${ofEach(l)}.`} url={`${SITE}/value/${l.key}`} /></div>
      {l.cents !== null && <div className="box"><Dollar cents={l.cents} id="all" /><p className="buy-big">{cents(l.cents)}</p><p>{ofEach(l)}</p><p style={{ marginTop: 8 }}><Grade cents={l.cents} /></p><p className="sub">{l.reasonable} of {l.teams.length} {l.noun} are reasonable</p></div>}</div>
    <nav className="seg" aria-label="Comparisons">{valueLeagues.filter((x) => x.level === l.level).map((x) => <Link key={x.key} href={`/value/${x.key}`} aria-current={x.key === l.key ? "page" : undefined}>{x.tab}</Link>)}</nav>
    <div className="frame"><div className="frame-in"><h3>{l.yAxis.short} vs. {l.xAxis.short.toLowerCase()}</h3><p className="sub">{l.teams.length} {l.noun}, {l.year}. {l.standard}.</p><LeagueScatter l={l} /></div></div>
    {past && <div className="frame"><div className="frame-in"><Lines {...past} /></div></div>}
    <Podium l={l} />
    <Abroad l={l} />
    <div className="frame"><div className="frame-in"><h3>{!good ? "Compared with others on the same budget" : l.priceLabel ? "What $1 buys" : "Paid correctly out of each $1"}</h3><p className="sub">{!good ? "1x is typical. This isn't a grade." : l.priceLabel ? "The line marks a reasonable price. Above it, you get more than you paid for." : "90¢ is the legal limit."}</p><LeagueBars l={l} kind="value" /></div></div>
    <div className="frame"><div className="frame-in"><h3>Everyone</h3><div className="scroll"><table style={{ marginTop: 10 }}>
      <thead><tr><th>Rank</th><th>{l.noun[0].toUpperCase() + l.noun.slice(1)}</th><th>{good ? (l.priceLabel ? "$1 buys" : "Paid correctly per $1") : "Compared with typical"}</th>{good && <th>Verdict</th>}{l.priceLabel && <><th>{l.priceLabel}</th><th>Reasonable</th></>}<th>{l.yAxis.label}</th><th>{l.xAxis.label}</th>{l.extra.map((e) => <th key={e.label}>{e.label}</th>)}</tr></thead>
      <tbody>{l.teams.map((t) => <tr key={t.id}><td className="n">{t.rank}</td><td><span className="who"><Badge art={t.art} /><Link href={teamHref(l, t)} prefetch={false}>{t.name}</Link></span></td><td className="n"><b>{headline(t)}</b></td>{good && <td><Mark t={t} /></td>}{l.priceLabel && <><td className="n">{l.priceFmt!(t.actual!)}</td><td className="n">{l.priceFmt!(t.fair!)}</td></>}<td className="n">{l.yAxis.fmt(t.y)}</td><td className="n">{l.xAxis.fmt(t.x)}</td>{l.extra.map((e) => <td key={e.label} className="n">{e.get(t.metrics) ?? "Not published"}</td>)}</tr>)}</tbody></table></div></div></div>
    <section className="prose"><h2>{good ? "What counts as reasonable" : "Why there's no grade"}</h2><p>{l.standardLong}</p>
      {good && <p>Reasonable means at least 90¢ of value per $1. Below 70¢ is poor and below 50¢ is very poor. The cutoffs are the same everywhere, so being the best of a bad bunch doesn&rsquo;t earn a good grade.</p>}
      {capped && <p>Cheap isn&rsquo;t enough. Anyone with more in poor condition than we accept can&rsquo;t score above 89¢, and at twice that, the most they can get is 69¢.</p>}
      {l.yards.map((y) => <p key={y.statement}>{y.statement} {y.sources.map((s) => <a key={s.url} href={s.url} style={{ marginRight: 10 }}>{s.name}</a>)}</p>)}
      {l.yards.length > 0 && <details><summary>The arithmetic</summary>{l.yards.map((y) => <p key={y.working} className="fine">{y.working} {y.caveats}</p>)}</details>}
      <h2>Worth knowing</h2>{l.notes.map((n) => <p key={n}>{n}</p>)}
      {l.left.length > 0 && <p>Left out because a number was missing or wasn&rsquo;t comparable: {l.left.slice(0, 40).join(", ")}{l.left.length > 40 && ` and ${l.left.length - 40} more`}.</p>}
      <h2>Sources</h2><ul>{l.sources.map((s) => <li key={s.url + s.name}><a href={s.url}>{s.name}</a>{s.year && ` (${s.year})`}</li>)}</ul></section>
  </main></>;
}
