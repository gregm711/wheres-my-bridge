import Link from "next/link";
import { Badge } from "./badge";
import type { Art } from "@/lib/art";

export type Bar = { id: string; label: string; n: number | null; text: string; art: Art; href: string };

/** Ranked bars with a flag or emblem under each, best on the left. */
export function Bars({ bars, gap, dense, mark }: { bars: Bar[]; gap?: { after: number; text: string }; dense?: boolean; mark?: { at: number; text: string } }) {
  const max = Math.max(...bars.map((b) => b.n ?? 0), mark?.at ?? 0) || 1;
  return (
    <ol className={`bars ${dense ? "dense" : ""}`}>
      {bars.map((b, i) => [
        <li key={b.id}><Link href={b.href} prefetch={false} aria-label={`${b.label}: ${b.text}`}>
          <span className="col">{mark && <u style={{ bottom: `${(mark.at / max) * 88}%` }} />}<em>{b.text}</em><i style={{ height: `${Math.max(1.5, ((b.n ?? 0) / max) * 88)}%`, background: b.art.color }} /></span>
          <Badge art={b.art} size={22} /><span className={`tilt ${b.label.length <= 3 ? "short" : ""}`}>{b.label}</span>
        </Link></li>,
        gap?.after === i + 1 && <li key="gap" className="gap" aria-hidden="true"><span>{gap.text}</span></li>,
      ])}
    </ol>
  );
}
