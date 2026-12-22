import { card } from "@/lib/share";
import { valueLeagues } from "@/lib/value";
import { cents } from "@/lib/words";
export const alt = "How efficiently does government spend?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default () => card({ eyebrow: "Federal, state and local", title: "How efficiently does government spend?", line: `What $1 buys: ${valueLeagues.filter((l) => l.cents !== null).sort((a, b) => a.cents! - b.cents!).map((l) => `${l.title.toLowerCase()} ${cents(l.cents!)}`).join(", ")}.` });
