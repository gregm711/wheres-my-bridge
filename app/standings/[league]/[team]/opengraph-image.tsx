import { artFor } from "@/lib/art";
import { projects } from "@/lib/data";
import { PROMISE_TEXT, verdict } from "@/lib/promise";
import { card } from "@/lib/share";
import { LEAGUES, standings } from "@/lib/standings";
export const dynamic = "force-static";
export const alt = "Budgets and deadlines kept";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default async function Image({ params }: { params: Promise<{ league: string; team: string }> }) {
  const { league, team } = await params, l = LEAGUES.find((x) => x.key === league), t = l && standings(projects, l).teams.find((x) => x.slug === team);
  if (!l || !t) return new Response("Not found", { status: 404 });
  return card({ eyebrow: l.name, title: t.name, number: t.promise === null || !t.ranked ? undefined : `${Math.round(t.promise)} of 100`, line: `${t.budget.hit} of ${t.budget.of} projects on budget, ${t.time.hit} of ${t.time.of} on time`,
    tag: t.promise === null || !t.ranked ? undefined : { text: PROMISE_TEXT[verdict(t.promise)], cents: t.promise }, badge: artFor(l.by === "state" ? null : t.name, l.by === "state" ? t.name : null).src });
}
