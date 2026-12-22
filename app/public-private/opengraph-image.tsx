import { comparisons } from "@/components/abroad";
import { card } from "@/lib/share";
export const alt = "Does government cost more than business?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default () => card({ eyebrow: "Public vs. private", title: "Does government cost more than business?", line: `${comparisons.length} jobs both sides do. Public wins ${comparisons.filter((c) => c.winner === "public").length}, private wins ${comparisons.filter((c) => c.winner === "private").length}, and the rest are unclear.` });
