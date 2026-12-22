import { Header } from "@/components/header";
import { projects } from "@/lib/data";

export const metadata = { title: "Free API" };
export default function Page() {
  const ex = projects.find((p) => p.disclosure.score === 5) ?? projects[0];
  return <><Header /><main id="main" className="wrap"><div className="prose">
    <h1>Free API</h1>
    <p>No key and no sign-up. Every response is JSON, works from the browser, and carries the official source link for each project.</p>
    <h2>Search projects</h2><pre>{`GET /api/v1/projects?state=NY&status=off_track&sort=cost_change`}</pre>
    <div className="scroll"><table><thead><tr><th>Parameter</th><th>What it does</th></tr></thead><tbody>
      {[["q", "Words in the name, place, agency or contractor"], ["status", "on_track, slipping, off_track, gone_quiet or no_baseline"], ["level", "federal, state or local"], ["state", "Two-letter code"], ["source", "Source key, listed in /api/v1/stats"], ["agency", "Exact agency name"], ["sort", "cost (default), cost_change, delay or name"], ["limit, offset", "Paging. Up to 500 at a time, 50 by default"], ["format", "json (default) or csv"]].map(([a, b]) => <tr key={a}><td><code>{a}</code></td><td>{b}</td></tr>)}
    </tbody></table></div>
    <h2>One project, with its full history</h2><pre>{`GET /api/v1/projects/${ex.id}`}</pre><p><a href={`/api/v1/projects/${ex.id}`}>Try it</a></p>
    <h2>Value for money</h2><pre>GET /api/v1/value?league=state-roads</pre><p>What $1 buys from each government, the price we call reasonable and why, and every underlying number. <a href="/api/v1/value">Try it</a></p>
    <h2>Worth it?</h2><pre>GET /api/v1/worth</pre><p>Return per $1 studies, the federal budget by area, and other rich countries. <a href="/api/v1/worth">Try it</a></p>
    <h2>Public vs. private</h2><pre>GET /api/v1/public-private</pre><p><a href="/api/v1/public-private">Try it</a></p>
    <h2>Promises kept</h2><pre>GET /api/v1/standings?league=federal-construction</pre><p><a href="/api/v1/standings">Try it</a></p>
    <h2>Totals</h2><pre>GET /api/v1/stats</pre><p><a href="/api/v1/stats">Try it</a></p>
    <h2>For tools and agents</h2><p>There&rsquo;s an <a href="/api/v1/openapi.json">OpenAPI description</a>, and a <a href="/api/v1/projects?format=csv">CSV of everything</a>.</p>
    <h2>Reading the numbers</h2><p>Money is in whole US dollars. <code>null</code> means the source doesn&rsquo;t publish it. Always read <code>cost.basis</code> and <code>schedule.basis</code>: they say exactly what is being compared, and it differs by source.</p>
  </div></main></>;
}
