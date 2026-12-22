import type { NextRequest } from "next/server";
import { generatedAt, projects, summary } from "@/lib/data";
import { filterProjects, parseQuery, toCsv } from "@/lib/query";

export function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const format = params.get("format") ?? "json";
  const { query, errors } = parseQuery(params);
  if (!["json", "csv"].includes(format)) errors.push("format must be one of: json, csv");
  if (errors.length) return Response.json({ errors }, { status: 400 });

  const found = filterProjects(projects, query);
  if (format === "csv") {
    // CSV is for spreadsheets, so it returns every match unless a limit is given.
    const rows = params.get("limit") ? found.slice(query.offset, query.offset + query.limit) : found.slice(query.offset);
    return new Response(toCsv(rows), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="projects.csv"' },
    });
  }
  const page = found.slice(query.offset, query.offset + query.limit);
  const next = query.offset + query.limit;
  return Response.json({
    total: found.length, limit: query.limit, offset: query.offset,
    nextOffset: next < found.length ? next : null, generatedAt, projects: page.map(summary),
  });
}
