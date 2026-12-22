import { projects } from "@/lib/data";
import { card } from "@/lib/share";
import { LEAGUES, standings } from "@/lib/standings";
export const dynamic = "force-static";
export const alt = "Who keeps their promises?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default async function Image({ params }: { params: Promise<{ league: string }> }) {
  const { league } = await params, l = LEAGUES.find((x) => x.key === league);
  if (!l) return new Response("Not found", { status: 404 });
  const { average: a } = standings(projects, l);
  return card({ eyebrow: l.name, title: "Who keeps their promises?", line: `${Math.round(a.onBudgetPct ?? 0)}% of projects are on budget and ${Math.round(a.onTimePct ?? 0)}% are on time.` });
}
