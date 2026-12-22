import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/header";
import { Share } from "@/components/share";
import { SITE } from "@/lib/site";
import { Badge } from "@/components/badge";
import { Grade } from "@/components/dollar";
import { LeagueChart } from "@/components/quadrant";
import { artFor } from "@/lib/art";
import { projects } from "@/lib/data";
import { signedPct, typicalDelay } from "@/lib/format";
import { LEAGUES, MIN_JUDGED, standings } from "@/lib/standings";
import type { Team } from "@/lib/standings";

type Props = { params: Promise<{ league: string }> };
export const generateStaticParams = () => LEAGUES.map((l) => ({ league: l.key }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { league } = await params;
  const l = LEAGUES.find((x) => x.key === league);
  return l ? { title: `${l.name} standings`, description: `Who keeps their budgets and deadlines. ${l.rules}` } : {};
}

const Meter = ({ hit, of }: { hit: number; of: number }) => of ? (
  <div className="meter"><b>{Math.round((hit / of) * 100)}%</b><i><u style={{ width: `${(hit / of) * 100}%` }} /></i><small>{hit} of {of}</small></div>
) : <span className="fine">No data</span>;

export default async function Page({ params }: Props) {
  const { league } = await params;
  const l = LEAGUES.find((x) => x.key === league);
  if (!l) notFound();
  const { teams, average } = standings(projects, l);
  const href = (t: Team) => `/standings/${l.key}/${t.slug}`;
  const line = (t: Team, avg = false) => (
    <tr key={t.slug} className={avg ? "avg" : ""}>
      <td className="n rank">{t.rank ?? ""}</td><th scope="row">{avg ? t.name : <span className="who"><Badge art={artFor(l.by === "state" ? null : t.name, l.by === "state" ? t.name : null)} /><Link href={href(t)}>{t.name}</Link></span>}</th>
      <td className="n big-n">{t.promise === null ? "" : Math.round(t.promise)}</td><td>{t.promise !== null && <Grade cents={t.promise} plan />}</td>
      <td><Meter {...t.budget} /></td><td><Meter {...t.time} /></td>
      <td className="n">{signedPct(t.costGrowthPct)}</td><td className="n">{typicalDelay(t.medianDelayDays)}</td><td className="n">{t.projects}</td>
    </tr>
  );
  const ranked = teams.filter((t) => t.ranked), rest = teams.filter((t) => !t.ranked);
  return <><Header />
    <main id="main" className="wrap"><div className="hero"><div><h1>Who keeps their promises?</h1><p>Every project&rsquo;s cost and deadline against the original plan, added up by dollars. That measures planning, not thrift: an overpriced project can still be on budget. For that, see <Link href="/">value</Link>.</p><Share text={`Who keeps their promises? ${l.name}, by budget and deadline.`} url={`${SITE}/standings/${l.key}`} /></div></div>
      <nav className="seg" aria-label="Leagues">{LEAGUES.map((x) => <Link key={x.key} href={`/standings/${x.key}`} aria-current={x.key === l.key ? "page" : undefined}>{x.name}</Link>)}</nav>
      <p className="fine">{l.rules}</p>
      <section className="panel"><h2>Up and to the right is better</h2><LeagueChart teams={teams} average={average} href={href} art={(t) => artFor(l.by === "state" ? null : t.name, l.by === "state" ? t.name : null)} /><p className="fine">Bigger dots have more projects. Dashed lines mark the league average.</p></section>
      <section className="panel"><h2>Standings</h2><div className="scroll"><table className="league">
        <thead><tr><th><span className="skip">Rank</span></th><th>Team</th><th>Score</th><th>Verdict</th><th>On budget</th><th>On time</th><th>Cost growth</th><th>Typical delay</th><th>Projects</th></tr></thead>
        <tbody>{ranked.map((t) => line(t))}{line(average, true)}</tbody></table></div>
        <p className="fine"><b>Score</b> averages each project&rsquo;s promise score, and bigger projects count for more. 100 means everything came in within 10% of the original cost and time. <b>On budget</b> means less than 5% over, and <b>on time</b> means less than 90 days late. <b>Typical delay</b> is the middle project, not the average.</p>
        <p className="fine">Costs grow for good reasons too, like added work. With this few projects, one can move a team several places.</p>
      </section>
      {rest.length > 0 && <details className="panel"><summary><b>Too few projects to rank ({rest.length})</b></summary><p className="fine">A team needs at least {MIN_JUDGED} projects with a budget comparison and {MIN_JUDGED} with a date comparison.</p><ul className="chips">{rest.map((t) => <li key={t.slug}><Link href={href(t)}>{t.name} ({t.projects})</Link></li>)}</ul></details>}
    </main></>;
}
