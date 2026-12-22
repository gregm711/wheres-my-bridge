import { artFor, photoFor } from "@/lib/art";
import { getProject } from "@/lib/data";
import { STATUS_TEXT, costLine, dateLine } from "@/lib/format";
import { card } from "@/lib/share";
import { priceFor } from "@/lib/value";
import { cents } from "@/lib/words";
export const dynamic = "force-static";
export const alt = "Project cost, deadline and status";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const p = getProject((await params).id);
  if (!p) return new Response("Not found", { status: 404 });
  const price = priceFor(p.id);
  return card({ eyebrow: p.agency ?? p.state ?? "Public project", title: p.name, line: `${costLine(p)} ${dateLine(p)}${price ? ` Each $1 bought ${cents(price.t.cents!)} of value.` : ""}`,
    tag: { text: STATUS_TEXT[p.status].label, color: { on_track: "#18794e", slipping: "#f2a600", off_track: "#c62828", gone_quiet: "#5b6b8c", no_baseline: "#8d9994" }[p.status] }, badge: artFor(p.agency, p.state).src, photo: photoFor(p.id)?.file, cents: price?.t.cents });
}
