import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge } from "@/components/badge";
import { StepChart } from "@/components/chart";
import { Dollar, Grade } from "@/components/dollar";
import { Header } from "@/components/header";
import { Share } from "@/components/share";
import { teamHref } from "@/components/league";
import { BeforeAfter, REPO, StatusTag } from "@/components/ui";
import { artFor, photoFor } from "@/lib/art";
import { generatedAt, getProject } from "@/lib/data";
import { STATUS_TEXT, costLine, dateLine, money, monthYear } from "@/lib/format";
import { promise, verdict } from "@/lib/promise";
import type { Project } from "@/lib/types";
import { SITE } from "@/lib/site";
import { priceFor } from "@/lib/value";
import { cents } from "@/lib/words";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = getProject((await params).id);
  return p ? { title: p.name, description: `${STATUS_TEXT[p.status].label}. ${costLine(p)} ${dateLine(p)}` } : {};
}

const STAGES = [["planning", "Planning"], ["design", "Design"], ["procurement", "Hiring"], ["construction", "Building"], ["closeout", "Finishing"]] as const;

function Stages({ stage }: { stage: string }) {
  const at = stage === "complete" ? STAGES.length : STAGES.findIndex(([k]) => k === stage);
  return <ol className="stages">{STAGES.map(([k, label], i) => <li key={k} className={i < at ? "done" : i === at ? "here" : ""} aria-current={i === at ? "step" : undefined}>{label}</li>)}</ol>;
}

function Timeline({ p }: { p: Project }) {
  const { start, original, current, actual } = p.schedule, end = actual ?? current;
  if (!end) return null;
  const day = (s: string) => Date.parse(s + "T00:00:00Z");
  const from = start ?? null;
  const facts = <div className="dates">
    {start && <div><span>Started</span><b>{monthYear(start)}</b></div>}
    {original && <div><span>First due</span><b>{monthYear(original)}</b></div>}
    <div><span>{actual ? "Finished" : "Due now"}</span><b>{monthYear(end)}</b></div>
  </div>;
  if (!from) return facts;
  const max = Math.max(day(end), day(original ?? end), day(generatedAt)), span = max - day(from);
  if (span <= 0) return facts;
  const at = (s: string) => Math.min(100, Math.max(0, ((day(s) - day(from)) / span) * 100));
  const side = (x: number) => (x < 18 ? "l" : x > 82 ? "r" : "");
  return <>
    <div className="time" aria-hidden="true">
      <div className="rail" /><div className="gone" style={{ width: `${at(actual ?? generatedAt)}%` }} />
      {original && original !== end && <div className={`mark top ${side(at(original))}`} style={{ left: `${at(original)}%` }}><em>First due</em></div>}
      {!actual && <div className={`mark bot ${side(at(generatedAt))}`} style={{ left: `${at(generatedAt)}%` }}><em>Today</em></div>}
    </div>{facts}</>;
}

export default async function Page({ params }: Props) {
  const p = getProject((await params).id);
  if (!p) notFound();
  const d = p.disclosure, photo = photoFor(p.id), kept = promise(p, generatedAt), price = priceFor(p.id);
  const checks: [boolean, string][] = [[d.originalBudget, "Original budget"], [d.currentCost, "Cost today"], [d.contractors, "Contractors"], [d.deadline, "Finish date"], [d.progress, "Actual progress"]];
  const costs = <StepChart points={p.history} kind="cost" end={generatedAt} />;
  const has = (k: "cost" | "completion") => new Set(p.history.map((h) => h[k]).filter(Boolean)).size > 1;
  const rows = [...p.history].reverse();
  return (
    <>
      <Header />
      <main id="main" className="wrap">
        {photo && <figure className="photo"><img src={photo.file} alt={photo.title.replace(/\.\w+$/, "")} /><figcaption>May show the site before or during the work. Photo: {photo.author ?? "unknown"}, <a href={photo.page}>{photo.license}</a></figcaption></figure>}
        <div className="detail-head"><h1>{p.name}</h1><p className="place who"><Badge art={artFor(p.agency, p.state)} size={34} />{[p.location ?? p.state, p.agency, p.sponsor !== p.agency && p.sponsor].filter(Boolean).join(" | ")}</p></div>
        <div className="verdict"><StatusTag status={p.status} size={30} /><span>{costLine(p)}</span><span>{dateLine(p)}</span></div>
        <Share text={`${p.name}: ${STATUS_TEXT[p.status].label.toLowerCase()}. ${costLine(p)} ${dateLine(p)}`} url={`${SITE}/projects/${p.id}`} />
        {p.stage ? <Stages stage={p.stage} /> : <p className="fine">Stage: {p.stageLabel ?? "not published"}</p>}
        {(kept.score !== null || price) && <div className="two">
          {kept.score !== null && <section className="panel"><h2>{p.schedule.actual || p.stage === "complete" ? "Did it keep its promise?" : "Is it keeping its promise?"}</h2>
            {kept.cost !== null && kept.time !== null ? <><p className="buy-big">{Math.round(kept.score)}<small> of 100</small></p><p style={{ margin: "8px 0" }}><Grade cents={kept.score} plan /></p></> : <p style={{ margin: "10px 0" }}>We can only check the {kept.cost === null ? "deadline. No original cost is published" : "cost. No start date and original deadline are published to measure time from"}, so it gets no overall score.</p>}
            <ul className="meters">{([["Cost", kept.cost], ["Time", kept.time]] as const).map(([k, v]) => <li key={k}><span>{k}</span>{v === null ? <em>Can&rsquo;t tell</em> : <><i><u className={`g-${verdict(v)}`} style={{ width: `${v}%` }} /></i><b>{Math.round(v)}</b></>}</li>)}</ul>
            <p className="fine">100 means no more than 10% over the original cost and time. 50 means about twice that.</p></section>}
          {price && <section className="panel"><h2>Was the price fair?</h2><Dollar cents={price.t.cents!} id="price" /><p className="buy-big">{cents(price.t.cents!)}</p><p>of value for each $1</p><p style={{ margin: "8px 0" }}><Grade cents={price.t.cents!} /></p><p className="fine">{price.l.priceFmt!(price.t.actual!)} a mile. Abroad, a similar mix of tunnel and surface track runs about {price.l.priceFmt!(price.t.fair!)}. <a href={teamHref(price.l, price.t)}>See how</a></p></section>}
        </div>}
        <div className="two">
          <section className="panel big"><h2>Money</h2><BeforeAfter p={p} />
            {p.cost.spent !== null && <p style={{ marginTop: 14 }}><b>{money(p.cost.spent)}</b> paid out so far{p.spentPct !== null && ` (${Math.round(p.spentPct)}%)`}.</p>}
            {p.cost.federal !== null && p.source !== "fta-grants" && <p style={{ marginTop: 6 }}><b>{money(p.cost.federal)}</b> {p.source === "fta-pipeline" ? "requested from" : p.source === "usaspending-contracts" ? "committed so far by" : "from"} the federal government.</p>}
            {price?.t.metrics.costUsd && p.source === "fta-grants" && <p style={{ marginTop: 6 }}><b>{money(price.t.metrics.costUsd)}</b> is the full project budget, from the <a href={price.t.sourceUrls[0]}>federal project profile</a>.</p>}
            {p.cost.basis && !(price && p.source === "fta-grants") && <p className="fine">{p.cost.basis}.</p>}
          </section>
          <section className="panel"><h2>{p.source === "permitting" ? "Time to get permits" : "Time"}</h2><Timeline p={p} />{p.schedule.basis && <p className="fine">{p.schedule.basis}.</p>}</section>
        </div>
        <div className="two">
          <section className="panel"><h2>Who&rsquo;s building it</h2>
            {p.contractors.length ? <ul className="checks">{p.contractors.map((c) => <li key={c.name}><div><b>{c.name}</b><br /><span className="fine">{c.role}</span></div></li>)}</ul> : <p>This source doesn&rsquo;t name the contractors.</p>}
            {p.rating && <p style={{ marginTop: 12 }}>The agency&rsquo;s own rating is <b>{p.rating}</b>.</p>}
          </section>
          <section className="panel"><h2>What&rsquo;s public: {d.score} of 5</h2>
            <ul className="checks">{checks.map(([ok, label]) => <li key={label} className={ok ? "" : "no"}><span aria-hidden="true">{ok ? "✓" : "✕"}</span>{label}{!ok && ": not published here"}</li>)}</ul>
          </section>
        </div>
        {has("cost") && <section className="panel"><h2>How the cost has changed</h2>{costs}</section>}
        {has("completion") && <section className="panel"><h2>How the finish date has moved</h2><StepChart points={p.history} kind="completion" end={generatedAt} /></section>}
        {rows.length > 1 && <details className="panel"><summary><b>Every published change ({rows.length})</b></summary><div className="scroll"><table><thead><tr><th>Date</th><th>Cost</th><th>Finish date</th><th>Note</th></tr></thead><tbody>{rows.map((h, i) => <tr key={i}><td className="n">{monthYear(h.date)}</td><td className="n">{h.cost ? money(h.cost) : ""}</td><td className="n">{h.completion ? monthYear(h.completion) : ""}</td><td>{h.note}</td></tr>)}</tbody></table></div></details>}
        <section className="panel"><h2>About this project</h2>
          {p.description && <p style={{ overflowWrap: "anywhere" }}>{p.description}</p>}
          {p.notes.map((n) => <p key={n} className="fine" style={{ overflowWrap: "anywhere" }}>{n}</p>)}
          <p style={{ marginTop: 14 }}><a href={p.sourceUrl}>See the official source</a> (as of {monthYear(p.asOf)}) · <a href={`/api/v1/projects/${p.id}`}>Raw data</a> · <a href={`${REPO}/issues/new?title=${encodeURIComponent(`Data problem: ${p.id}`)}`}>Report a mistake</a></p>
        </section>
      </main>
    </>
  );
}
