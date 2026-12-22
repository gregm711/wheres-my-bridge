import { generatedAt, getProject } from "@/lib/data";
import { promise } from "@/lib/promise";
import { priceFor } from "@/lib/value";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const project = getProject((await params).id);
  const price = project && priceFor(project.id);
  // promise: 100 is within 10% of plan. price: cents of value per dollar, where a mile can be compared.
  return project ? Response.json({ ...project, promise: promise(project, generatedAt), price: price ? { centsPerDollar: +price.t.cents!.toFixed(1), actual: price.t.actual, reasonable: price.t.fair, unit: price.l.priceUnit } : null }) : Response.json({ errors: ["No project with that id"] }, { status: 404 });
}
