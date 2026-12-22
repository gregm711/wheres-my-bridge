import type { NextRequest } from "next/server";
import { verdict } from "@/lib/promise";
import { valueLeagues } from "@/lib/value";

const r1 = (n: number | null) => (n === null ? null : +n.toFixed(1));
export function GET(req: NextRequest) {
  const key = req.nextUrl.searchParams.get("league");
  if (key && !valueLeagues.some((l) => l.key === key))
    return Response.json({ errors: [`league must be one of: ${valueLeagues.map((l) => l.key).join(", ")}`] }, { status: 400 });
  return Response.json({
    leagues: valueLeagues.filter((l) => !key || l.key === key).map((l) => ({
      key: l.key, level: l.level, title: l.title, year: l.year, graded: l.mode === "standard", basis: l.basis, standard: l.standard, standardExplained: l.standardLong, yardsticks: l.yards,
      centsPerDollar: r1(l.cents), reasonableCount: l.mode === "standard" ? l.reasonable : null, xMeasure: l.xAxis.label, yMeasure: l.yAxis.label, notes: l.notes, sources: l.sources, leftOut: l.left, otherCountries: l.peers,
      teams: l.teams.map((t) => ({ rank: t.rank, id: t.id, name: t.name, state: t.state ?? null, centsPerDollar: r1(t.cents), verdict: t.cents === null ? null : verdict(t.cents), actualPrice: t.actual, reasonablePrice: t.fair, heldDownBecause: t.capped, versusTypical: t.versusTrend === null ? null : +t.versusTrend.toFixed(2), x: t.x, y: t.y, spent: t.spent, projectId: t.projectId ?? null, metrics: t.metrics, sourceUrls: t.sourceUrls })),
    })),
  });
}
