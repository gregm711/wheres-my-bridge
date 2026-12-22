import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/header";
import { Lines } from "@/components/lines";
import { ReturnBars } from "@/components/returns";
import { Scatter } from "@/components/scatter";
import { Share } from "@/components/share";
import { SITE } from "@/lib/site";
import { PROOF_TEXT, areas, budgetYear, latest, lines, pairs, returns, worth } from "@/lib/worth";

export const metadata: Metadata = { title: "Is it worth the money?", description: "What the public gets back for each dollar, how the US compares with other rich countries, and where we found no study of the return." };
const usd = (n: number) => (n >= 1e12 ? `$${(n / 1e12).toFixed(1)}T` : `$${Math.round(n / 1e9)}B`);
const by = (m: string) => returns.filter((r) => r.measure === m);

/** One spending figure against one result, for every rich country. */
function Against({ x, y, xLabel, yLabel, xText, yText, xTicks, yTicks, xRange, yRange }: { x: string; y: string; xLabel: string; yLabel: string; xText: (n: number) => string; yText: (n: number) => string; xTicks: number[]; yTicks: number[]; xRange: [number, number]; yRange: [number, number] }) {
  const dots = pairs(x, y).map((p) => ({ id: p.code, name: p.name, label: p.name, x: p.x, y: p.y, xText: `${xText(p.x)} (${p.xYear})`, yText: `${yText(p.y)} (${p.yYear})`, img: `/art/countries/${worth.countries[p.code][1]}.svg`, flag: true, warn: false, color: "#5b6b8c", href: `https://data.worldbank.org/country/${worth.countries[p.code][1]}` }));
  return <Scatter dots={dots} focus="USA" xLabel={xLabel} yLabel={yLabel} xRange={xRange} yRange={yRange} xTicks={xTicks.map((at) => ({ at, text: xText(at) }))} yTicks={yTicks.map((at) => ({ at, text: String(at) }))} />;
}

export default function Page() {
  const defense = areas.find((a) => a.key === "National Defense")!;
  const military = Object.keys(worth.indicators.militaryUsd.values).map((c) => ({ c, n: latest("militaryUsd", c)! })).sort((a, b) => b.n - a.n).slice(0, 10), top = military[0].n;
  const health = pairs("healthPerPerson", "lifeExpectancy"), us = health.find((p) => p.code === "USA")!, longer = health.filter((p) => p.y > us.y).length;
  return <><Header /><main id="main" className="wrap">
    <div className="hero"><div><h1>Is it worth the money?</h1><p>Doing a job cheaply is one test. This is the other: what do we get back, and should we be paying for it at all?</p><Share text="Is government spending worth the money?" url={`${SITE}/worth-it`} /></div>
      <div className="box"><p className="buy-big">{Math.round(defense.share)}¢</p><p>of each federal $1 goes to defense</p><p className="sub" style={{ marginTop: 10 }}>We found no credible study showing what that returns. That isn&rsquo;t proof it&rsquo;s wasted. We just couldn&rsquo;t find anyone who can show it either way.</p></div></div>

    <h2 className="big-h">Where each federal dollar goes</h2><p className="sub">{budgetYear} budget year, and whether anyone can show it pays off. The label grades the evidence, not the spending.</p>
    <div className="frame"><div className="frame-in"><ol className="areas">{areas.map((a) => <li key={a.key}><span className="name">{a.name}<small>{a.text}</small></span><span className="track"><i style={{ width: `${(a.share / areas[0].share) * 100}%` }} /></span><b>{a.share.toFixed(a.share < 10 ? 1 : 0)}¢<small>{usd(a.usd)}</small></b><em className={`proof p-${a.proof}`}>{PROOF_TEXT[a.proof]}</em></li>)}</ol>
      <p className="fine">Smaller areas aren&rsquo;t shown. Source: <a href="https://fiscaldata.treasury.gov/datasets/monthly-treasury-statement/">Monthly Treasury Statement</a>, September {budgetYear}.</p></div></div>

    <h2 className="big-h">What came back for each $1</h2><p className="sub">Only programs somebody has measured, good and bad. Tap one for the source and the catch.</p>
    <div className="frame"><div className="frame-in"><h3>What people got</h3><p className="sub">The value to the people helped, for each $1 it cost taxpayers after any savings or extra taxes came back. Handing someone $1 in cash scores about $1. The thin line is the range of likely answers.</p><ReturnBars rows={by("mvpf")} max={3} />
      <p className="fine">&ldquo;Paid for itself&rdquo; means the study found the children later paid enough extra tax, or needed enough less help, to cover the cost. These are past programs, so expanding one today may not do the same.</p></div></div>
    <div className="frame"><div className="frame-in"><h3>What everyone got</h3><p className="sub">All benefits to society against all costs, including costs that fall on companies and families. Below $1 loses money, and below $0 does harm.</p><ReturnBars rows={by("benefit-cost")} max={12} /></div></div>
    <div className="frame"><div className="frame-in"><h3>What checking up brings in</h3><p className="sub">Money recovered or saved for each $1 spent on audits and enforcement. The watchdogs count their own results, so read theirs with care.</p><ReturnBars rows={by("revenue-per-dollar")} max={15} /></div></div>
    <p className="fine">These three charts measure different things, so don&rsquo;t compare a number in one with a number in another.</p>

    <h2 className="big-h">Health: the most money, not the best results</h2><p className="sub">Americans spend {`$${Math.round(us.x).toLocaleString("en-US")}`} a person, public and private. People live longer in {longer} of the {health.length - 1} other rich countries here.</p>
    <div className="frame"><div className="frame-in"><h3>Life expectancy vs. health spending</h3><p className="sub">Up and to the left is better. Spending is adjusted for what money buys in each country. Diet, guns, drugs and driving matter too, not just health care. Source: <a href={worth.indicators.healthPerPerson.url}>World Bank</a></p>
      <Against x="healthPerPerson" y="lifeExpectancy" xLabel="Health spending per person" yLabel="Life expectancy, years" xText={(n) => `$${Math.round(n).toLocaleString("en-US")}`} yText={(n) => `${n.toFixed(1)} years`} xTicks={[2000, 4000, 6000, 8000, 10000, 12000, 14000]} yTicks={[74, 76, 78, 80, 82, 84]} xRange={[1000, 14500]} yRange={[73, 85.5]} /></div></div>
    <div className="frame"><div className="frame-in"><Lines {...lines("healthGdp")} title="Health spending as a share of the economy" sub="Public and private together." kind="pct" start={["mid", "CHE", "DEU", "GBR", "JPN"]} add="Add a country" /></div></div>
    <div className="frame"><div className="frame-in"><Lines {...lines("lifeExpectancy")} title="Life expectancy" sub="Years a baby born that year could expect to live." kind="num" unit=" years" start={["mid", "CHE", "DEU", "GBR", "JPN"]} add="Add a country" /></div></div>

    <h2 className="big-h" id="defense">Defense: the biggest question mark</h2><p className="sub">The payoff is wars that don&rsquo;t happen, and nobody can count those. Here&rsquo;s what can be checked.</p>
    <div className="frame"><div className="frame-in"><h3>Who spends the most</h3><p className="sub">Military spending in {worth.indicators.militaryUsd.values.USA.slice(-1)[0][0]}, in US dollars. Pay and prices are lower in China and Russia, so their real gap with the US is smaller than it looks. Source: <a href={worth.indicators.militaryUsd.url}>World Bank, from SIPRI</a></p>
      <ol className="abroad">{military.map(({ c, n }) => <li key={c} className={c === "USA" ? "us" : ""}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/art/countries/${worth.countries[c][1]}.svg`} alt="" width="30" height="22" /><span>{worth.countries[c][0]}<small>{latest("militaryGdp", c)?.toFixed(1)}% of its economy</small></span><i style={{ width: `${(n / top) * 100}%` }} /><b>{usd(n)}</b></li>)}</ol></div></div>
    <div className="frame"><div className="frame-in"><Lines {...lines("militaryGdp")} title="Military spending as a share of the economy" sub="By this measure, US spending has fallen since the Cold War." kind="pct" start={["mid", "CHN", "RUS", "GBR", "DEU"]} add="Add a country" /></div></div>

    <section className="prose"><h2>How to read this</h2><p>There&rsquo;s no single number for whether spending is right. Some of it buys a return you can measure. Some keeps a promise, like a pension. Some is insurance, like an army. We show a return only where a study measured one, and say so when we couldn&rsquo;t find one.</p>
      <p>Studies disagree. One estimate for food stamps is $1.04 per $1, and a newer one that follows children into adulthood is about $62. Where we know of a big disagreement, it&rsquo;s in the note under the bar.</p>
      <p>For whether the job was done at a fair price, see <Link href="/">value</Link>.</p></section>
  </main></>;
}
