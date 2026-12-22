import { PROMISE_TEXT, VERDICT_TEXT, verdict } from "@/lib/promise";

export const Grade = ({ cents, plan }: { cents: number; plan?: boolean }) => <span className={`grade g-${verdict(cents)}`}>{(plan ? PROMISE_TEXT : VERDICT_TEXT)[verdict(cents)]}</span>;

/** A dollar bill, inked only as far as the value you got. */
export function Dollar({ cents, id }: { cents: number; id: string }) {
  const W = 300, H = 128, w = (Math.min(100, Math.max(0, cents)) / 100) * W;
  const face = <><rect x="2" y="2" width={W - 4} height={H - 4} rx="7" className="note" /><rect x="11" y="11" width={W - 22} height={H - 22} rx="4" className="rim" /><path d="M20 34q22-14 44 0t44 0M192 34q22-14 44 0t44 0M20 98q22 14 44 0t44 0M192 98q22 14 44 0t44 0" className="curl" /><ellipse cx="150" cy="64" rx="37" ry="44" className="oval" /><path d="M150 32v64M164 48q-3-9-14-9t-14 11q0 10 14 14t14 14q0 11-14 11t-15-9" className="mark" />{[[30, 30], [270, 30], [30, 102], [270, 102]].map(([x, y]) => <text key={`${x}${y}`} x={x} y={y} textAnchor="middle">1</text>)}</>;
  return <svg className={`dollar g-${verdict(cents)}`} viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><clipPath id={`d-${id}`}><rect width={w} height={H} /></clipPath><g className="blank">{face}</g><g clipPath={`url(#d-${id})`}>{face}</g>{cents < 99 && <path d={`M${w} 0V${H}`} className="cut" />}</svg>;
}
