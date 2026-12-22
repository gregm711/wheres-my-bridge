import type { NextRequest } from "next/server";
import { generatedAt, projects } from "@/lib/data";
import { LEAGUES, standings } from "@/lib/standings";

export function GET(req: NextRequest) {
  const key = req.nextUrl.searchParams.get("league");
  if (key && !LEAGUES.some((l) => l.key === key))
    return Response.json({ errors: [`league must be one of: ${LEAGUES.map((l) => l.key).join(", ")}`] }, { status: 400 });
  return Response.json({
    generatedAt,
    leagues: LEAGUES.filter((l) => !key || l.key === key).map((l) => ({ ...l, ...standings(projects, l) })),
  });
}
