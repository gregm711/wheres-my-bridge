import { generatedAt, projects, sourceMeta } from "@/lib/data";

const count = (key: (p: (typeof projects)[number]) => string | null) =>
  projects.reduce<Record<string, number>>((acc, p) => {
    const k = key(p) ?? "none";
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});

export function GET() {
  return Response.json({
    total: projects.length, generatedAt, sources: sourceMeta,
    byStatus: count((p) => p.status), byLevel: count((p) => p.level), byState: count((p) => p.state),
    byDisclosureScore: count((p) => String(p.disclosure.score)),
  });
}
