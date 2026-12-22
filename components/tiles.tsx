import Link from "next/link";

const GRID: Record<string, [number, number]> = {
  AK: [1, 1], ME: [1, 12], VT: [2, 11], NH: [2, 12], WA: [3, 2], ID: [3, 3], MT: [3, 4], ND: [3, 5], MN: [3, 6], IL: [3, 7], WI: [3, 8], MI: [3, 9], NY: [3, 10], RI: [3, 11], MA: [3, 12],
  OR: [4, 2], NV: [4, 3], WY: [4, 4], SD: [4, 5], IA: [4, 6], IN: [4, 7], OH: [4, 8], PA: [4, 9], NJ: [4, 10], CT: [4, 11],
  CA: [5, 2], UT: [5, 3], CO: [5, 4], NE: [5, 5], MO: [5, 6], KY: [5, 7], WV: [5, 8], VA: [5, 9], MD: [5, 10], DE: [5, 11],
  AZ: [6, 3], NM: [6, 4], KS: [6, 5], AR: [6, 6], TN: [6, 7], NC: [6, 8], SC: [6, 9], DC: [6, 10],
  OK: [7, 5], LA: [7, 6], MS: [7, 7], AL: [7, 8], GA: [7, 9], HI: [8, 1], TX: [8, 5], FL: [8, 10], PR: [8, 12],
};

export function StateTiles({ counts, current, href }: { counts: Record<string, number>; current: string; href: (state: string) => string }) {
  const shade = (n: number) => (n >= 50 ? "t4" : n >= 15 ? "t3" : n >= 5 ? "t2" : "t1");
  return (
    <>
      <nav className="tiles" aria-label="Projects by state">
        {Object.entries(GRID).sort(([, a], [, b]) => a[0] - b[0] || a[1] - b[1]).map(([s, [row, col]]) => {
          const n = counts[s] ?? 0, style = { gridRow: row, gridColumn: col };
          return n ? (
            <Link key={s} href={href(current === s ? "" : s)} style={style} className={shade(n)} aria-current={current === s || undefined} aria-label={`${s}, ${n} projects`} scroll={false} prefetch={false}>{s}<small>{n}</small></Link>
          ) : <span key={s} style={style}>{s}</span>;
        })}
      </nav>
      <p className="fine">The number is how many projects we track there. More tracked projects means better public data, not worse management.</p>
    </>
  );
}
