import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "./badge";
import { Scene, sceneFor } from "./scene";
import { artFor, photoFor } from "@/lib/art";
import { STATUS_TEXT, costLine, dateLine, money } from "@/lib/format";
import type { Project, Status } from "@/lib/types";

export const REPO = "https://github.com/gregm711/wheres-my-bridge";

/** Each status has its own road-sign shape, so it never relies on color alone. */
export function Sign({ status, size = 20 }: { status: Status; size?: number }) {
  const mark = { stroke: "#fff", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" } as const;
  const shape: Record<Status, ReactNode> = {
    on_track: <><circle cx="12" cy="12" r="11" fill="var(--ok)" /><path d="M7 12.5l3.5 3.5L17 9" {...mark} /></>,
    slipping: <><rect x="4" y="4" width="16" height="16" rx="2" transform="rotate(45 12 12)" fill="var(--slip)" /><path d="M12 7v6M12 16.6v.1" {...mark} stroke="#15201c" /></>,
    off_track: <><path d="M7.4 1h9.2L23 7.4v9.2L16.6 23H7.4L1 16.6V7.4z" fill="var(--off)" /><path d="M8 8l8 8M16 8l-8 8" {...mark} /></>,
    gone_quiet: <><rect x="1.5" y="1.5" width="21" height="21" rx="4" fill="var(--quiet)" /><path d="M7 12h.1M12 12h.1M17 12h.1" {...mark} strokeWidth={3.4} /></>,
    no_baseline: <><circle cx="12" cy="12" r="10" fill="none" stroke="var(--none)" strokeWidth="2.4" strokeDasharray="4 3" /><path d="M8 12h8" {...mark} stroke="var(--none)" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{shape[status]}</svg>;
}

export const StatusTag = ({ status, size }: { status: Status; size?: number }) => (
  <span className="status"><Sign status={status} size={size} />{STATUS_TEXT[status].label}</span>
);

export function BeforeAfter({ p }: { p: Project }) {
  const { original, current } = p.cost;
  if (current === null) return null;
  const max = Math.max(original ?? 0, current);
  const line = (cls: string, label: string, n: number) => (
    <div className={cls}><span>{label}</span><b>{money(n)}</b><i className="bar" style={{ width: `${(n / max) * 100}%` }} /></div>
  );
  return (
    <div className="ba">
      {original !== null && line("was", "Original", original)}
      {line("now", p.source === "fta-grants" ? "Federal grant" : "Now", current)}
    </div>
  );
}

/** A project with its photo, or a drawing of the kind of thing it is. */
export function Card({ p }: { p: Project }) {
  const photo = photoFor(p.id), art = artFor(p.agency, p.state);
  return (
    <li className="pc">
      <div className="pic">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo ? <img src={photo.file} alt="" loading="lazy" decoding="async" /> : <Scene kind={sceneFor(p)} />}
        <StatusTag status={p.status} />
      </div>
      <div className="body">
        <h3><Link href={`/projects/${p.id}`} prefetch={false}>{p.name}</Link></h3>
        <p className="place"><Badge art={art} size={26} /><span>{[p.agency, p.location ?? p.state].filter(Boolean).join(", ")}</span></p>
        <p>{costLine(p)} {dateLine(p)}</p>
        <BeforeAfter p={p} />
      </div>
    </li>
  );
}
