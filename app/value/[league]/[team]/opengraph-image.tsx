import { VERDICT_TEXT, verdict } from "@/lib/promise";
import { card } from "@/lib/share";
import { getLeague } from "@/lib/value";
import { cents, ofEach, versusLine } from "@/lib/words";
export const dynamic = "force-static";
export const alt = "What each dollar buys here";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default async function Image({ params }: { params: Promise<{ league: string; team: string }> }) {
  const { league, team } = await params, l = getLeague(league), t = l?.teams.find((x) => x.id === team);
  if (!l || !t) return new Response("Not found", { status: 404 });
  return t.cents === null ? card({ eyebrow: l.title, title: t.name, line: `${versusLine(l, t)}.`, badge: t.art.src })
    : card({ eyebrow: `${l.title}, ranked ${t.rank} of ${l.teams.length}`, title: t.name, number: cents(t.cents), line: ofEach(l), tag: { text: VERDICT_TEXT[verdict(t.cents)], cents: t.cents }, cents: t.cents, badge: t.art.src });
}
