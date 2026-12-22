import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/header";
import { Share } from "@/components/share";
import { SITE } from "@/lib/site";
import { Badge } from "@/components/badge";
import { ShotChart } from "@/components/quadrant";
import { Card, StatusTag } from "@/components/ui";
import { artFor } from "@/lib/art";
import { projects } from "@/lib/data";
import { signedPct, typicalDelay } from "@/lib/format";
import { LEAGUES, standings, teamProjects } from "@/lib/standings";

type Props = { params: Promise<{ league: string; team: string }> };
function load(league: string, team: string) {
  const l = LEAGUES.find((x) => x.key === league);
  if (!l) return null;
  const table = standings(projects, l), t = table.teams.find((x) => x.slug === team);
  return t ? { l, t, ...table } : null;
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { league, team } = await params, f = load(league, team);
  return f ? { title: `${f.t.name}: ${f.l.name}`, description: `${f.t.budget.hit} of ${f.t.budget.of} projects on budget, ${f.t.time.hit} of ${f.t.time.of} on time.` } : {};
}

export default async function Page({ params }: Props) {
  const { league, team } = await params, f = load(league, team);
  if (!f) notFound();
  const { l, t, teams, average } = f, mine = teamProjects(projects, l, t).sort((a, b) => (b.cost.current ?? 0) - (a.cost.current ?? 0));
  const p = (v: number | null) => (v === null ? "No data" : `${Math.round(v)}%`);
  const tiles: [string, string, string][] = [
    ["Promise score", t.promise === null ? "No data" : `${Math.round(t.promise)} of 100`, average.promise === null ? "No data" : String(Math.round(average.promise))], ["On budget", p(t.onBudgetPct), p(average.onBudgetPct)], ["On time", p(t.onTimePct), p(average.onTimePct)],
    ["Cost growth", signedPct(t.costGrowthPct), signedPct(average.costGrowthPct)], ["Typical delay", typicalDelay(t.medianDelayDays), typicalDelay(average.medianDelayDays)],
  ];
  const all = `/projects?source=${l.source}&${l.by}=${encodeURIComponent(t.name)}`;
  return <><Header /><main id="main" className="wrap">
    <div className="detail-head"><h1 className="who"><Badge art={artFor(l.by === "state" ? null : t.name, l.by === "state" ? t.name : null)} size={64} />{t.name}</h1><p className="place"><Link href={`/standings/${l.key}`}>{l.name}</Link>{t.rank ? `, ranked ${t.rank} of ${teams.filter((x) => x.ranked).length}` : ", too few projects to rank"}</p></div>
    <Share text={`${t.name}: ${t.budget.hit} of ${t.budget.of} projects on budget, ${t.time.hit} of ${t.time.of} on time.`} url={`${SITE}/standings/${l.key}/${t.slug}`} />
    <ul className="legend stats">{tiles.map(([label, v, avg]) => <li key={label}><div>{label}<b>{v}</b><small>League: {avg}</small></div></li>)}</ul>
    <section className="panel"><h2>Every project, on one chart</h2><ShotChart projects={mine} />
      <p className="keys"><StatusTag status="on_track" /><StatusTag status="slipping" /><StatusTag status="off_track" />{mine.some((x) => x.status === "gone_quiet") && <StatusTag status="gone_quiet" />}</p>
      <p className="fine">Each mark is a project. The green box is on budget and on time. {l.rules}</p></section>
    <h2 style={{ margin: "28px 0 12px" }}>Biggest projects</h2><ul className="cards">{mine.slice(0, 8).map((x) => <Card key={x.id} p={x} />)}</ul>
    {mine.length > 8 && <p style={{ marginTop: 16 }}><Link href={all}>See all {mine.length} projects</Link></p>}
  </main></>;
}
