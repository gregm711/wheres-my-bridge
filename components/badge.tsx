import type { Art } from "@/lib/art";

/** A state flag, agency emblem, or initials when neither exists. */
export function Badge({ art, size = 28 }: { art: Art; size?: number }) {
  const h = art.flag ? Math.round(size * 0.68) : size;
  if (!art.src) return <span className="badge initials" style={{ width: size, height: size, background: art.color, fontSize: size * 0.4 }} aria-hidden="true">{art.initials}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={`badge ${art.flag ? "flag" : ""}`} src={art.src} alt="" width={size} height={h} loading="lazy" decoding="async" />;
}
