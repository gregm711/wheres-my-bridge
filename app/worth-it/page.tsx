import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/header";
import { Lines } from "@/components/lines";
import { ReturnBars } from "@/components/returns";
import { Scatter } from "@/components/scatter";
import { Share } from "@/components/share";
import { SITE } from "@/lib/site";
import { PROOF_TEXT, areas, budgetYear, latest, lines, pairs, returns, schools, worth } from "@/lib/worth";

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
  const pupils = Object.entries(schools.values).map(([c, [x, y]]) => ({ id: c, name: worth.countries[c][0], label: worth.countries[c][0], x, y, xText: `$${Math.round(x / 1000)}K a student`, yText: `Science score ${Math.round(y)}`, img: `/art/countries/${worth.countries[c][1]}.svg`, flag: true, color: "#5b6b8c", href: `https://data.worldbank.org/country/${worth.countries[c][1]}` }));
  const [usCost, usScore] = schools.values.USA, cheaper = Object.values(schools.values).filter(([x, y]) => x < usCost && y > usScore).length;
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

    <h2 className="big-h" id="schools">Schools: a lot of money, decent results</h2><p className="sub">US 15-year-olds beat the rich-country average in science ({schools.scores.US.science} vs. {schools.scores.OECD.science}) and reading ({schools.scores.US.reading} vs. {schools.scores.OECD.reading}), and matched it in math ({schools.scores.US.math}). {cheaper} countries here did better in science while spending less.</p>
    <div className="frame"><div className="frame-in"><h3>Science scores vs. school spending</h3><p className="sub">Up and to the left is better. Spending covers ages 6 to 15, public and private, adjusted for what money buys in each country. The OECD says to treat the US scores with caution, because its sample fell short of the standard. Sources: <a href={schools.sourceUrl}>spending and science</a>, <a href={schools.scoresUrl}>all scores</a></p>
      <Scatter dots={pupils} focus="USA" xLabel="Spending per student, ages 6 to 15" yLabel="Science score" xRange={[20000, 312000]} yRange={[380, 550]} xTicks={[50000, 100000, 150000, 200000, 250000, 300000].map((at) => ({ at, text: `$${at / 1000}K` }))} yTicks={[400, 425, 450, 475, 500, 525, 550].map((at) => ({ at, text: String(at) }))} /></div></div>

    <h2 className="big-h" id="defense">Defense: the biggest question mark</h2><p className="sub">The payoff is wars that don&rsquo;t happen, and nobody can count those. Here&rsquo;s what can be checked.</p>
    <div className="frame"><div className="frame-in"><h3>Who spends the most</h3><p className="sub">Military spending in {worth.indicators.militaryUsd.values.USA.slice(-1)[0][0]}, in US dollars. Pay and prices are lower in China and Russia, so their real gap with the US is smaller than it looks. Source: <a href={worth.indicators.militaryUsd.url}>World Bank, from SIPRI</a></p>
      <ol className="abroad">{military.map(({ c, n }) => <li key={c} className={c === "USA" ? "us" : ""}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/art/countries/${worth.countries[c][1]}.svg`} alt="" width="30" height="22" /><span>{worth.countries[c][0]}<small>{latest("militaryGdp", c)?.toFixed(1)}% of its economy</small></span><i style={{ width: `${(n / top) * 100}%` }} /><b>{usd(n)}</b></li>)}</ol></div></div>
    <div className="frame"><div className="frame-in"><Lines {...lines("militaryGdp")} title="Military spending as a share of the economy" sub="By this measure, US spending has fallen since the Cold War." kind="pct" start={["mid", "CHN", "RUS", "GBR", "DEU"]} add="Add a country" /></div></div>

    <div className="kpis">
      <div className="box">Clean department-wide audits<b>0 of 9</b><p className="sub">The Pentagon has had nine full audits. In 2026 it again couldn&rsquo;t give auditors enough evidence to judge its books. That doesn&rsquo;t mean money is missing. <a href="https://www.dodig.mil/In-the-Spotlight/Article/4649309/press-release-independent-auditors-reports-on-the-dow-fy-2026-and-fy-2025-finan/">Inspector General</a></p></div>
      <div className="box">Aircraft that never met their goal<b>41 of 53</b><p className="sub">Types of aircraft that missed their yearly goal for being ready to fly every year from 2016 to 2025. <a href="https://www.gao.gov/assets/gao-27-109568.pdf">GAO</a></p></div>
      <div className="box">Air Force planes ready to fly<b>59%</b><p className="sub">Down from 73% in 2016, for the planes GAO checked. <a href="https://www.gao.gov/assets/gao-27-109568.pdf">GAO</a></p></div>
    </div>
    <div className="podium">
      <section className="box"><h3>The case for more</h3><p style={{ marginTop: 10 }}>The Commission on the National Defense Strategy said in 2024 that the US isn&rsquo;t prepared for a major war, and that spending should head toward a Cold War-sized effort.</p><p className="fine"><a href="https://www.armed-services.senate.gov/download/nds-commission-final-report-073024">Read the report</a></p></section>
      <section className="box"><h3>The case for less</h3><p style={{ marginTop: 10 }}>The Congressional Budget Office worked out that a smaller defense budget could save $959B over ten years. It lists options and doesn&rsquo;t recommend them.</p><p className="fine"><a href="https://www.cbo.gov/publication/60557">Options for Reducing the Deficit, 2025 to 2034</a></p></section>
    </div>

    <h2 className="big-h" id="fixes">Fixes nobody has finished</h2><p className="sub">Congress&rsquo;s own watchdog keeps a list of overlap and waste that agencies or Congress could fix.</p>
    <div className="kpis"><div className="box">Still open<b>610</b><p className="sub">Recommendations made since 2011 that aren&rsquo;t fully done.</p></div><div className="box">What they could save<b>$100B+</b><p className="sub">GAO&rsquo;s own estimate if they were all finished. <a href="https://files.gao.gov/reports/GAO-26-108505/index.html">GAO, 2026</a></p></div></div>

    <section className="prose"><h2>How to read this</h2><p>There&rsquo;s no single number for whether spending is right. Some of it buys a return you can measure. Some keeps a promise, like a pension. Some is insurance, like an army. We show a return only where a study measured one, and say so when we couldn&rsquo;t find one.</p>
      <p>Studies disagree. One estimate for food stamps is $1.04 per $1, and a newer one that follows children into adulthood is about $62. Where we know of a big disagreement, it&rsquo;s in the note under the bar.</p>
      <p>For whether the job was done at a fair price, see <Link href="/">value</Link>.</p></section>
  </main></>;
}
