"use client";
import { useId, useState } from "react";

export type Dot = { id: string; name: string; label: string; x: number; y: number; xText: string; yText: string; extra?: string; warn?: boolean; img?: string | null; flag?: boolean; color: string; href: string };
type Tick = { at: number; text: string };
type Props = {
  dots: Dot[]; xTicks: Tick[]; yTicks: Tick[]; xRange: [number, number]; yRange: [number, number];
  xLabel: string; yLabel: string; logX?: boolean; logY?: boolean; focus?: string;
  /** The reasonable line, in data units, with the good side above it. Omit when there is no fair standard. */
  line?: [number, number][]; lineText?: string; shade?: boolean; goodText?: [string, string];
};
type Box = { x: number; y: number; w: number; h: number };
const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Quality against cost. The green corner is where you want to be. */
export function Scatter({ dots, xTicks, yTicks, xRange, yRange, xLabel, yLabel, logX, logY, focus, line, lineText, shade, goodText }: Props) {
  const uid = useId(), [on, setOn] = useState<string | null>(null);
  const W = 1000, H = 560, L = 66, R = 16, T = 12, B = 62;
  const f = (v: number) => (logX ? Math.log(v) : v), g = (v: number) => (logY ? Math.log(v) : v);
  const X = (v: number) => L + ((f(v) - f(xRange[0])) / (f(xRange[1]) - f(xRange[0]))) * (W - L - R);
  const Y = (v: number) => H - B - ((g(v) - g(yRange[0])) / (g(yRange[1]) - g(yRange[0]))) * (H - T - B);
  const iw = 25, ih = (d: Dot) => (d.flag ? 17 : 25);
  const taken: Box[] = dots.map((d) => ({ x: X(d.x) - iw / 2, y: Y(d.y) - ih(d) / 2, w: iw, h: ih(d) }));
  const labels = dots.map((d) => {
    const x = X(d.x), y = Y(d.y), w = d.label.length * 7.1 + 6, h = 16, spots: Box[] = [
      { x: x + 15, y: y - 8, w, h }, { x: x - 15 - w, y: y - 8, w, h }, { x: x - w / 2, y: y - ih(d) / 2 - 17, w, h }, { x: x - w / 2, y: y + ih(d) / 2 + 1, w, h }];
    const free = spots.find((s) => s.x >= L && s.x + s.w <= W && s.y >= 0 && s.y + s.h <= H - B && !taken.some((b) => hits(b, s)));
    if (free) taken.push(free);
    return free;
  });
  const pts = line?.map(([x, y]) => `${X(x).toFixed(1)} ${Y(y).toFixed(1)}`);
  const cur = dots.find((d) => d.id === (on ?? focus));
  return (
    <div className="scatter">
      {pts && <p className="key">{shade && <><span><i className="k-good" />{goodText?.[0] ?? "Good value"}</span><span><i className="k-bad" />{goodText?.[1] ?? "Poor value"}</span></>}<span><i className="k-line" />{lineText}</span>{dots.some((d) => d.warn) && <span><i className="k-warn" />Marked down: too much in poor condition</span>}</p>}
      <div className="plot"><svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`${yLabel} against ${xLabel}. The table below has every value.`}>
        <clipPath id={`${uid}plot`}><rect x={L} y={T} width={W - L - R} height={H - T - B} /></clipPath>
        {pts && <g clipPath={`url(#${uid}plot)`}>{shade && <><rect x={L} y={T} width={W - L - R} height={H - T - B} className="bad" /><path d={`M${pts.join("L")}L${X(line![line!.length - 1][0])} -9999L-9999 -9999L-9999 ${Y(line![0][1])}Z`} className="good" /></>}<path d={`M${pts.join("L")}`} className="pareto" /></g>}
        {yTicks.map((t) => <g key={t.at}><path d={`M${L - 6} ${Y(t.at)}h6`} className="tick" /><text x={L - 10} y={Y(t.at) + 4} textAnchor="end">{t.text}</text></g>)}
        {xTicks.map((t) => <g key={t.at}><path d={`M${X(t.at)} ${H - B}v6`} className="tick" /><text x={X(t.at)} y={H - B + 21} textAnchor="middle">{t.text}</text></g>)}
        <text x={(L + W - R) / 2} y={H - 8} textAnchor="middle" className="axis">{xLabel}</text>
        <text transform={`translate(13 ${(T + H - B) / 2}) rotate(-90)`} textAnchor="middle" className="axis">{yLabel}</text>
        {dots.map((d) => { const x = X(d.x), y = Y(d.y), h = ih(d), hot = cur?.id === d.id; return (
          <a key={d.id} href={d.href} aria-label={`${d.name}: ${d.yText}, ${d.xText}`} className={hot ? "hot" : ""} onPointerEnter={() => setOn(d.id)} onPointerLeave={() => setOn(null)} onFocus={() => setOn(d.id)} onBlur={() => setOn(null)}>
            <circle cx={x} cy={y} r="17" fill="transparent" />
            {d.img ? <><clipPath id={`${uid}${d.id}`}>{d.flag ? <rect x={x - iw / 2} y={y - h / 2} width={iw} height={h} rx="3" /> : <circle cx={x} cy={y} r={iw / 2} />}</clipPath>
              <image href={d.img} x={x - iw / 2} y={y - h / 2} width={iw} height={h} preserveAspectRatio={d.flag ? "xMidYMid slice" : "xMidYMid meet"} clipPath={`url(#${uid}${d.id})`} />
              {d.flag && <rect x={x - iw / 2} y={y - h / 2} width={iw} height={h} rx="3" className="edge" />}</> : <circle cx={x} cy={y} r="8" fill={d.color} className="ring" />}
            {d.warn && <rect x={x - iw / 2 - 2} y={y - h / 2 - 2} width={iw + 4} height={h + 4} rx="4" className="warn" />}
          </a>); })}
        {dots.map((d, i) => labels[i] && <text key={d.id} x={labels[i]!.x + 3} y={labels[i]!.y + 12.5} className={`lab ${cur?.id === d.id ? "hot" : ""}`}>{d.label}</text>)}
      </svg>
      {cur && <div className="tip" role="status" style={{ left: `${(X(cur.x) / W) * 100}%`, top: `${(Y(cur.y) / H) * 100}%`, transform: `translate(${X(cur.x) > W * 0.68 ? "calc(-100% - 18px)" : "18px"}, ${Y(cur.y) > H * 0.6 ? "-100%" : "0"})` }}>
        <b>{cur.name}</b><span>{cur.yText}</span><span>{cur.xText}</span>{cur.extra && <span>{cur.extra}</span>}</div>}
      </div>
    </div>
  );
}
