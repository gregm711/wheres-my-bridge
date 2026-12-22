import Link from "next/link";
import { comparisons } from "@/components/abroad";
import { Dollar, Grade } from "@/components/dollar";
import { Header } from "@/components/header";
import { LeagueScatter, Podium, Trio } from "@/components/league";
import { Lines } from "@/components/lines";
import { Scene } from "@/components/scene";
import { Share } from "@/components/share";
import { credits } from "@/lib/art";
import { projects } from "@/lib/data";
import type { Level } from "@/lib/types";
import { SITE } from "@/lib/site";
import { trendFor } from "@/lib/trends";
import { getLeague, valueLeagues } from "@/lib/value";
import { cents } from "@/lib/words";

const LEVELS: [Level, string][] = [["state", "States"], ["local", "Cities"], ["federal", "Federal"]];
type Props = { searchParams: Promise<{ level?: string | string[] }> };

export default async function Home({ searchParams }: Props) {
  const asked = (await searchParams).level, level = LEVELS.find(([k]) => k === asked)?.[0] ?? "state";
  const leagues = valueLeagues.filter((l) => l.level === level), first = leagues.find((l) => l.mode === "standard");
  const graded = valueLeagues.filter((l) => l.cents !== null).sort((a, b) => a.cents! - b.cents!);
  const bridge = credits.photos["fhwa-3269"];
  return <><Header /><main id="main" className="wrap">
    <div className="hero"><div><h1>How efficiently does government spend?</h1><p>We compare what federal, state and local governments pay with what the job should reasonably cost. See who does the most with the least, down to the single project.</p><Share text="How efficiently does government spend?" url={SITE} /></div>
      <nav className="news" aria-label="Highlights">
        <Link href="/worth-it"><em>Worth it?</em><b>What do we get back for the money?</b><small>Returns per $1, other countries, and defense</small></Link>
        <Link href="/projects"><em>Projects</em><b>Track {projects.length.toLocaleString("en-US")} big projects</b><small>First price, price now, and when they&rsquo;ll be done</small></Link>
        <Link href="/public-private"><em>Public vs. private</em><b>Does government cost more than business?</b><small>{comparisons.length} jobs both sides do</small></Link>
      </nav></div>
    <h2 style={{ fontSize: 34 }}>What $1 buys</h2><p className="sub">$1 means the price was reasonable. The faded part is what was paid on top.</p>
    <ul className="buys">{graded.map((l) => <li key={l.key}><Link className="box" href={`/value/${l.key}`}><Dollar cents={l.cents!} id={l.key} /><span className="big">{cents(l.cents!)}</span><b>{l.title}</b><p className="sub">{l.reasonable} of {l.teams.length} {l.noun} reasonable</p><p style={{ marginTop: 8 }}><Grade cents={l.cents!} /></p></Link></li>)}</ul>
    <h2 style={{ fontSize: 34, marginTop: 64 }}>Is it getting better?</h2>
    <div className="duo">{["subways", "city-buses", "federal-payments"].flatMap((k) => { const l = getLeague(k), past = l && trendFor(l); return past ? [<div key={k} className="frame"><div className="frame-in"><Lines {...past} /></div></div>] : []; })}</div>
    <h2 style={{ fontSize: 34, margin: "64px 0 16px" }}>Who does the most with the least?</h2>
    <nav className="seg" id="levels" aria-label="Level of government">{LEVELS.map(([k, label]) => <Link key={k} href={k === "state" ? "/#levels" : `/?level=${k}#levels`} scroll={false} aria-current={k === level ? "page" : undefined}>{label}</Link>)}</nav>
    {first && <><p className="sub" style={{ marginTop: 14 }}><Link href={`/value/${first.key}`}>{first.title}</Link>, {first.year}</p><Trio l={first} /></>}
    <div className="with-side" style={{ marginTop: 64 }}>
      <nav className="side-nav" aria-label="On this page">{leagues.map((l) => <a key={l.key} href={`#${l.key}`}>{l.tab}</a>)}</nav>
      <div>{leagues.map((l) => <section key={l.key} id={l.key} className="sec"><h2>{l.title}</h2><p>{l.about}</p>
        <div className="frame"><div className="frame-in"><h3>{l.ask}</h3><p className="sub">{l.teams.length} {l.noun}, {l.year}. {l.standard}.</p><LeagueScatter l={l} /></div></div>
        <Podium l={l} n={3} /><p style={{ marginTop: 14 }}><Link href={`/value/${l.key}`}>See all {l.teams.length} {l.noun} and how this works</Link></p></section>)}</div>
    </div>
    <div className="promo3">
      <Link className="tile" href="/projects">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={bridge.file} alt="" /><h3>Track a project</h3><p>Every big project gets a page: budget, cost, builder, deadline and progress</p></Link>
      <Link className="tile" href="/standings"><Scene kind="road" /><h3>Who keeps their promises?</h3><p>Project budgets and deadlines, added up by agency</p></Link>
      <Link className="tile" href="/developers"><Scene kind="tech" /><h3>Take the data</h3><p>Free API and spreadsheets, no key needed</p></Link>
    </div>
  </main></>;
}
