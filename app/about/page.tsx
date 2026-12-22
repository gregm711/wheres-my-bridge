import { Header } from "@/components/header";
import { REPO, StatusTag } from "@/components/ui";
import { projects, sourceMeta } from "@/lib/data";
import { STATUS_TEXT } from "@/lib/format";
import { STATUSES } from "@/lib/query";
import { SOURCES } from "@/lib/sources";

export const metadata = { title: "How it works" };
export default function Page() {
  const full = projects.filter((p) => p.disclosure.score === 5).length;
  return <><Header /><main id="main" className="wrap"><div className="prose">
    <h1>How it works</h1>
    <p>There are two questions here, and they have different answers. <b>Value</b>: how much do you get for the money? <b>Promises</b>: do projects cost and take what was promised? An agency can pay triple for a bridge and still be on budget, because it budgeted for triple.</p>
    <h2>What $1 buys</h2>
    <p>We work out what a job should reasonably cost, then compare it with what was paid. If a mile of track should cost $100M and it cost $250M, each $1 bought 40¢ of value. The cutoffs are the same everywhere: 90¢ and up is reasonable, below 70¢ is poor, and below 50¢ is very poor. If a whole group overpays, the whole group gets a bad grade.</p>
    <p>&ldquo;Reasonable&rdquo; has to come from somewhere, so each comparison says which of these it uses:</p>
    <ul><li><b>The law.</b> Federal programs must keep wrong payments under 10%.</li><li><b>Other countries.</b> What the same thing costs abroad, adjusted for what money buys there. When we have a few cities to pick from, we use the most expensive one.</li><li><b>The best proof we have.</b> For roads and bridges we found no fair foreign numbers, so we use what states that keep them in good shape pay. That&rsquo;s a weaker test, because all 50 could be overpaying.</li></ul>
    <p>Where none of those works, as with parks and airports, we show the numbers and give no grade.</p>
    <p>A low score is a reason to ask questions, not proof of waste. Weather, geography, age and one odd year all matter, and we can&rsquo;t adjust for everything.</p>
    <h2>From one project to a whole agency</h2>
    <p>Each project gets a promise score: the original cost and time, plus 10%, against what it took. The 10% is the Energy Department&rsquo;s <a href="https://www.energy.gov/documents/doe-o-413-3-cprogram-and-project-management-acquisition-capital-assets2026-07-23pdf">own bar for its big projects</a>. We add the projects up by dollars to score the agency, so a $5B miss counts for more than a $50M one. Some projects published their first budget very early, before design was done, and those are more likely to look bad.</p>
    <h2>Projects</h2>
    <p>Governments publish a lot about their projects, but it&rsquo;s scattered across agencies that all count differently. We pull it together, line up the original numbers with today&rsquo;s, and link every project to its official source.</p>
    <p>For each project we look for five things: the original budget, cost today, contractors, finish date and actual progress. Only {full} of the {projects.length.toLocaleString("en-US")} projects here have all five.</p>
    <h2>What each status means</h2>
    <ul style={{ listStyle: "none", padding: 0 }}>{STATUSES.map((s) => <li key={s}><StatusTag status={s} /><br />{STATUS_TEXT[s].help}.</li>)}</ul>
    <p>A cost counts as up at 5% or more over the original. A project counts as late at 90 days or more past its original date.</p>
    <h2>Read this before you quote a number</h2>
    <ul>
      <li><b>A higher cost isn&rsquo;t always an overrun.</b> Agencies add work to projects. The data shows the total grew, not why.</li>
      <li><b>&ldquo;Original&rdquo; means the first figure the source published.</b> Some projects had grown before then.</li>
      <li><b>Some projects start with a small early contract.</b> When the first figure clearly covered only design or early work, we show no comparison.</li>
      <li><b>&ldquo;Gone quiet&rdquo; is about the paperwork.</b> The bridge may be open. The official record just doesn&rsquo;t say so.</li>
      <li><b>The same project can appear twice,</b> for example as a grant and as a city project. Don&rsquo;t add up totals across sources.</li>
      <li><b>This is not every project.</b> It&rsquo;s the ones with public data worth tracking. States with more projects here publish more.</li>
    </ul>
    <h2>Where the data comes from</h2>
    <div className="scroll"><table><thead><tr><th>Source</th><th>Projects</th><th>What it gives us</th><th>What&rsquo;s missing</th></tr></thead><tbody>
      {Object.entries(SOURCES).map(([k, s]) => <tr key={k}><td><a href={s.url}>{s.name}</a></td><td className="n">{sourceMeta[k]?.count ?? 0}</td><td>{s.gives}</td><td>{s.misses}</td></tr>)}
    </tbody></table></div>
    <h2>Thanks</h2><p>The design is inspired by <a href="https://artificialanalysis.ai">Artificial Analysis</a>, who do this for AI models and made comparing quality with cost look easy. We aren&rsquo;t affiliated with them.</p>
    <h2>Found a mistake?</h2><p><a href={`${REPO}/issues/new`}>Tell us on GitHub</a>. If the official source is wrong, only the agency can fix it, but we&rsquo;d still like to know.</p>
  </div></main></>;
}
