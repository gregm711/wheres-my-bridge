import type { Metadata } from "next";
import { Versus, comparisons } from "@/components/abroad";
import { Header } from "@/components/header";
import { Share } from "@/components/share";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Public vs. private", description: "The same job done by government and by companies: who does it for less, and who does it better?" };

export default function Page() {
  const won = (k: string) => comparisons.filter((c) => c.winner === k).length;
  return <><Header /><main id="main" className="wrap">
    <div className="hero"><div><h1>Does government cost more than business?</h1><p>Sometimes both do the same job. Here&rsquo;s who does it for less, and what you give up. Public comes out ahead in {won("public")} of {comparisons.length}, private in {won("private")}, and the rest have no clear winner.</p><Share text="Does government cost more than business?" url={`${SITE}/public-private`} /></div></div>
    <div className="versus">{comparisons.map((c) => <Versus key={c.key} c={c} />)}</div>
    <section className="prose"><h2>How to read this</h2><p>These are the few jobs where both sides publish numbers that can be compared. The customers and the rules often differ, so open &ldquo;Is that fair?&rdquo; before you quote one.</p></section>
  </main></>;
}
