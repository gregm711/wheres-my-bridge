import { VERDICT_TEXT, verdict } from "@/lib/promise";
import { card } from "@/lib/share";
import { getLeague } from "@/lib/value";
import { cents, ofEach } from "@/lib/words";
export const dynamic = "force-static";
export const alt = "What each dollar buys";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default async function Image({ params }: { params: Promise<{ league: string }> }) {
  const l = getLeague((await params).league);
  if (!l) return new Response("Not found", { status: 404 });
  return l.cents === null ? card({ eyebrow: l.title, title: l.ask, line: l.about }) : card({ eyebrow: l.title, title: l.ask, number: cents(l.cents), line: ofEach(l), tag: { text: VERDICT_TEXT[verdict(l.cents)], cents: l.cents }, cents: l.cents });
}
