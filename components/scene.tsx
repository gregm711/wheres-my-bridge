import type { ReactNode } from "react";
import type { Project } from "@/lib/types";

export type SceneKind = "bridge" | "road" | "rail" | "water" | "wall" | "embassy" | "base" | "building" | "energy" | "science" | "tech" | "air" | "park" | "home";
const RULES: [SceneKind, RegExp][] = [
  ["wall", /border (barrier|wall)|vertical (border )?barrier|barrier system|BBT-|waterborne barrier/i],
  ["embassy", /embassy|consulate/i], ["bridge", /bridge|crossing|viaduct|overpass/i],
  ["water", /\bdam\b|lock|canal|water|sewer|reservoir|aqueduct|tunnel no|pump|CSO|flood|dredg|wharf|pier|dock|seawall|waterfront|levee|resilien/i],
  ["air", /airport|runway|taxiway|hangar|aircraft|\bair (base|station)|airfield|ATCT|aviation/i],
  ["energy", /solar|wind|transmission|energy storage|pumped storage|petroleum|renewable|geothermal|nuclear|plutonium|uranium|waste treatment/i],
  ["park", /\bparks?\b|playground|garden/i], ["home", /housing|homes|shelter|barracks|dormitory|residential/i],
];

/** Pick a drawing from what the project is called, falling back to its source. */
export function sceneFor(p: Pick<Project, "name" | "source" | "category" | "agency">): SceneKind {
  if (p.source === "it-dashboard") return "tech";
  const isTransit = p.source.startsWith("fta") || p.source.startsWith("mta");
  if (isTransit && !/bridge/i.test(p.name)) return "rail";
  for (const [kind, re] of RULES) if (re.test(p.name) || (kind !== "bridge" && kind !== "park" && re.test(p.category ?? ""))) return kind;
  if (p.source === "doe") return "science";
  if (["fhwa", "txdot", "udot"].includes(p.source) || /surface transport|highway|street/i.test(p.category ?? "")) return "road";
  if (/Army|Navy|Air Force|Coast Guard/.test(p.agency ?? "")) return "base";
  return "building";
}

const windows = (x: number, y: number, cols: number, rows: number, dx = 14, dy = 16) =>
  Array.from({ length: cols * rows }, (_, i) => <rect key={i} x={x + (i % cols) * dx} y={y + Math.floor(i / cols) * dy} width="7" height="9" rx="1" className="lit" />);

const ART: Record<SceneKind, ReactNode> = {
  bridge: <><path d="M0 150h320" className="w" /><path d="M85 45v115M235 45v115" className="s6" /><path d="M0 92Q60 88 85 48Q160 150 235 48Q260 88 320 92" className="s2" /><path d="M110 78v42M135 98v22M160 102v18M185 98v22M210 78v42M35 88v32M285 88v32" className="s1" /><rect y="118" width="320" height="8" className="f" /></>,
  road: <><path d="M0 128Q80 96 160 110T320 92V180H0z" className="h" /><path d="M136 104h22L250 180H50z" className="f" /><path d="M147 110l-1 10M146 128l-2 16M143 152l-3 28" className="d" /><path d="M236 104V62M214 62h44v20h-44z" className="s3" /></>,
  rail: <><path d="M0 142h320" className="s3" /><path d="M20 142v12M60 142v12M100 142v12M140 142v12M180 142v12M220 142v12M260 142v12M300 142v12" className="s2" /><path d="M44 82q0-14 14-14h176q34 0 46 34l8 24q2 10-10 10H44z" className="f" /><g className="lit"><rect x="60" y="82" width="34" height="22" rx="3" /><rect x="104" y="82" width="34" height="22" rx="3" /><rect x="148" y="82" width="34" height="22" rx="3" /><path d="M196 82h36q16 0 24 22h-60z" /></g><path d="M0 50h320M150 50l-14 18M150 50l14 18" className="s1" /></>,
  water: <><path d="M60 60h200l24 84H36z" className="f" /><path d="M92 60v84M126 60v84M160 60v84M194 60v84M228 60v84" className="d" /><path d="M0 146q20-10 40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0V180H0z" className="w2" /><path d="M0 162q20-8 40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0" className="d" /></>,
  wall: <><path d="M0 134L70 84l48 34 60-56 74 62 68-28v84H0z" className="h" />{Array.from({ length: 24 }, (_, i) => <rect key={i} x={4 + i * 13.4} y={86 + i * 0.8} width="6" height="70" className="f" />)}<rect y="84" width="320" height="5" className="f" transform="rotate(3.4 0 84)" /></>,
  embassy: <><path d="M60 78l100-34 100 34z" className="f" /><path d="M72 86h176v64H72z" className="h" />{[84, 114, 144, 174, 204, 230].map((x) => <rect key={x} x={x} y="86" width="10" height="64" className="f" />)}<rect x="52" y="148" width="216" height="8" className="f" /><path d="M160 44V14h30l-7 8 7 8h-30" className="s3" /></>,
  base: <><path d="M30 150V96q50-46 100 0v54z" className="f" /><path d="M54 150v-40h52v40" className="lit" /><rect x="150" y="104" width="130" height="46" className="h" />{windows(160, 114, 8, 1)}<path d="M206 104V44M206 48h34v20h-34" className="s3" /><path d="M0 150h320" className="s3" /></>,
  building: <><rect x="70" y="50" width="70" height="104" className="f" />{windows(80, 60, 4, 5)}<rect x="152" y="84" width="96" height="70" className="h" />{windows(162, 96, 6, 3)}<path d="M262 154V34M210 34h84M262 34l-30-12M222 34v22" className="s3" /><path d="M0 154h320" className="s3" /></>,
  energy: <><path d="M0 150Q90 118 180 142T320 128V180H0z" className="h" /><path d="M96 150V66M206 144V50" className="s3" /><g className="s6"><path d="M96 66l-4-40M96 66l34 20M96 66l-34 20" /><path d="M206 50l-3-34M206 50l30 17M206 50l-30 17" /></g><path d="M252 152l14-28h48l-10 28z" className="f" /></>,
  science: <><ellipse cx="160" cy="92" rx="92" ry="32" className="s3" /><ellipse cx="160" cy="92" rx="92" ry="32" className="s3" transform="rotate(60 160 92)" /><ellipse cx="160" cy="92" rx="92" ry="32" className="s3" transform="rotate(120 160 92)" /><circle cx="160" cy="92" r="13" className="lit" /></>,
  tech: <><rect x="66" y="36" width="188" height="102" rx="8" className="f" /><rect x="76" y="46" width="168" height="82" rx="3" className="h" /><path d="M94 64h46M94 80h84M94 96h64M94 112h30" className="lits" /><path d="M130 158h60M160 138v20" className="s6" /></>,
  air: <><path d="M0 146h320" className="s6" /><path d="M20 162h30M80 162h30M140 162h30M200 162h30M260 162h30" className="d" /><path d="M60 104l152-46q28-6 36 4t-16 18l-44 14-34 38-16 2 16-32-44 12-14 16-10 2 6-20z" className="f" /><path d="M276 146V74M262 74h28l-5-20h-18z" className="s3" /></>,
  park: <><path d="M0 142Q90 116 180 138T320 126V180H0z" className="h" /><path d="M84 146V94M228 142V84M150 146v-30" className="s6" /><circle cx="84" cy="74" r="32" className="f" /><circle cx="228" cy="62" r="36" className="f" /><circle cx="150" cy="104" r="20" className="f" /></>,
  home: <><rect x="40" y="74" width="74" height="80" className="f" />{windows(52, 86, 4, 4)}<rect x="122" y="46" width="78" height="108" className="h" />{windows(134, 58, 4, 6)}<rect x="208" y="88" width="72" height="66" className="f" />{windows(220, 100, 4, 3)}<path d="M0 154h320" className="s3" /></>,
};

export const Scene = ({ kind }: { kind: SceneKind }) => (
  <svg className={`scene sc-${kind}`} viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="180" className="sky" /><circle cx="272" cy="38" r="15" className="sun" />{ART[kind]}</svg>
);
