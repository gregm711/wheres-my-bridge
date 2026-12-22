import Link from "next/link";
import { StatusBridge } from "@/components/bridge";
import { Header } from "@/components/header";
import { StateTiles } from "@/components/tiles";
import { Card, StatusTag } from "@/components/ui";
import { projects } from "@/lib/data";
import { LEVEL_TEXT, STATUS_TEXT } from "@/lib/format";
import { STATUSES, filterProjects, parseQuery } from "@/lib/query";

const PAGE = 30;
type Search = Record<string, string | string[] | undefined>;

export const metadata = { title: "Projects" };

export default async function Projects({ searchParams }: { searchParams: Promise<Search> }) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) if (typeof v === "string" && v) params.set(k, v);
  const { query, errors } = parseQuery(params, PAGE);
  const found = filterProjects(projects, query);
  const page = found.slice(query.offset, query.offset + PAGE);

  const link = (changes: Record<string, string>) => {
    const next = new URLSearchParams();
    for (const k of ["q", "status", "level", "state", "source", "agency", "sort"]) {
      const v = changes[k] ?? params.get(k) ?? "";
      if (v) next.set(k, v);
    }
    if (changes.offset && changes.offset !== "0") next.set("offset", changes.offset);
    return next.size ? `/projects?${next}` : "/projects";
  };
  const anyStatus = filterProjects(projects, query, ["status"]);
  const byStatus = STATUSES.map((s) => ({ s, n: anyStatus.filter((p) => p.status === s).length }));
  const byState: Record<string, number> = {};
  for (const p of filterProjects(projects, query, ["state"])) if (p.state) byState[p.state] = (byState[p.state] ?? 0) + 1;
  const states = [...new Set(projects.map((p) => p.state).filter((s): s is string => !!s))].sort();
  const filtered = ["q", "status", "level", "state", "source", "agency"].some((k) => params.get(k));

  return (
    <>
      <Header />
      <main id="main" className="wrap">
        <div className="hero"><div><h1>Every project, dollar by dollar</h1>
          <p>What {projects.length.toLocaleString("en-US")} big public projects were supposed to cost, what they cost now, and when they&rsquo;ll be done.</p></div></div>
        <nav aria-label="Filter by status">
          <div className="bridge"><StatusBridge parts={byStatus} total={anyStatus.length} current={query.status} href={(s) => link({ status: query.status === s ? "" : s })} /></div>
          <p className="fine" style={{ marginBottom: 16 }}>Each stretch of the deck is a share of projects. The dashed stretch is missing because nobody published enough to judge it.</p>
          <ul className="legend">
            {byStatus.map(({ s, n }) => (
              <li key={s}><Link href={link({ status: query.status === s ? "" : s })} aria-current={query.status === s || undefined} scroll={false} prefetch={false}>
                <StatusTag status={s} /><b>{n}</b><small>{STATUS_TEXT[s].help}</small>
              </Link></li>
            ))}
          </ul>
        </nav>
        <details className="map" open={!!query.state}><summary>Pick a state</summary>
          <StateTiles counts={byState} current={query.state} href={(state) => link({ state })} />
        </details>
        <form className="filters" action="/projects" role="search">
          {(["status", "source", "agency"] as const).map((k) => query[k] && <input key={k} type="hidden" name={k} value={query[k]} />)}
          <input key={`q-${query.q}`} type="search" name="q" defaultValue={query.q} placeholder="Search a project, city or contractor" aria-label="Search projects" />
          <select key={`st-${query.state}`} name="state" defaultValue={query.state} aria-label="State"><option value="">All states</option>{states.map((s) => <option key={s}>{s}</option>)}</select>
          <select key={`l-${query.level}`} name="level" defaultValue={query.level} aria-label="Who runs it"><option value="">Anyone running it</option>{Object.entries(LEVEL_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <select key={`so-${query.sort}`} name="sort" defaultValue={query.sort} aria-label="Sort by"><option value="cost">Biggest first</option><option value="cost_change">Biggest cost increase</option><option value="delay">Longest delay</option><option value="name">A to Z</option></select>
          <button>Search</button>
        </form>
        {errors.length > 0 && <p role="alert">Some filters in this link weren&rsquo;t recognized: {errors.join("; ")}.</p>}
        <p className="count">
          <span>{found.length.toLocaleString("en-US")} project{found.length === 1 ? "" : "s"}{query.agency && ` from ${query.agency}`}</span>
          {filtered && <Link href="/projects">Clear filters</Link>}
          <a href={`/api/v1/projects?${new URLSearchParams([...params].filter(([k]) => k !== "offset").concat([["format", "csv"]]))}`}>Download as a spreadsheet</a>
        </p>
        {page.length ? <ul className="cards">{page.map((p) => <Card key={p.id} p={p} />)}</ul> : <p>No projects match. Try fewer words or <Link href="/projects">clear the filters</Link>.</p>}
        <nav className="pager" aria-label="Pages">
          {query.offset > 0 ? <Link href={link({ offset: String(Math.max(0, query.offset - PAGE)) })}>← Previous</Link> : <span />}
          {query.offset + PAGE < found.length && <Link href={link({ offset: String(query.offset + PAGE) })}>Next →</Link>}
        </nav>
      </main>
    </>
  );
}
