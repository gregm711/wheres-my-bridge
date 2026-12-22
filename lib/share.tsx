import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { verdict } from "./promise";
import type { Verdict } from "./promise";

export const size = { width: 1200, height: 630 };
const COLOR: Record<Verdict, string> = { good: "#18794e", fair: "#c98700", poor: "#dd6b20", bad: "#c62828" };
const uri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

/** The same bill as on the site, as a plain picture. */
function bill(cents: number) {
  const w = (Math.min(100, Math.max(0, cents)) / 100) * 300;
  const face = `<rect x="2" y="2" width="296" height="124" rx="7" fill="#dcebdc" stroke="#2d6a4f" stroke-width="3"/><rect x="11" y="11" width="278" height="106" rx="4" fill="none" stroke="#2d6a4f" stroke-width="1.6"/><path d="M20 34q22-14 44 0t44 0M192 34q22-14 44 0t44 0M20 98q22 14 44 0t44 0M192 98q22 14 44 0t44 0" fill="none" stroke="#2d6a4f" stroke-width="1.6"/><ellipse cx="150" cy="64" rx="37" ry="44" fill="#b9d8bf" stroke="#2d6a4f" stroke-width="2.4"/><path d="M150 32v64M164 48q-3-9-14-9t-14 11q0 10 14 14t14 14q0 11-14 11t-15-9" fill="none" stroke="#1d4d38" stroke-width="6" stroke-linecap="round"/>`;
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 128" width="900" height="384"><defs><clipPath id="a"><rect width="${w}" height="128"/></clipPath></defs><g opacity=".16">${face}</g><g clip-path="url(#a)">${face}</g>${cents < 99 ? `<path d="M${w} 0V128" stroke="${COLOR[verdict(cents)]}" stroke-width="5"/>` : ""}</svg>`);
}
const file = async (path: string) => `data:image/${path.endsWith(".png") ? "png" : "jpeg"};base64,${await readFile(join(process.cwd(), "public", path), "base64")}`;

type Card = {
  eyebrow: string; title: string; number?: string; line?: string; tag?: { text: string; cents?: number; color?: string };
  /** Draws the bill filled to this many cents. */
  cents?: number | null; badge?: string | null; photo?: string | null;
};
export async function card({ eyebrow, title, number, line, tag, cents, badge, photo }: Card) {
  const [serif, sans, mark, picture] = await Promise.all([
    readFile(join(process.cwd(), "assets/Newsreader-Regular.ttf")), readFile(join(process.cwd(), "assets/InstrumentSans-Medium.ttf")),
    badge ? file(badge) : null, photo ? file(photo) : null]);
  const right = picture ?? (cents != null ? bill(cents) : null), short = title.length > 90 ? `${title.slice(0, 88).trimEnd()}…` : title;
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", background: "#fff", color: "#0b0b0b", fontFamily: "Sans" }}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: right ? 660 : 1200, padding: "52px 40px 48px 60px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 26, color: "#636766" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {mark && <img src={mark} alt="" width={72} height={52} style={{ objectFit: "contain" }} />}<span>{eyebrow}</span></div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontFamily: "Serif", fontSize: short.length > 60 ? 46 : short.length > 30 ? 58 : right ? 72 : 96, lineHeight: 1.04, letterSpacing: "-0.02em" }}>{short}</div>
          {number && <div style={{ display: "flex", fontFamily: "Serif", fontSize: 128, lineHeight: 1, letterSpacing: "-0.03em", marginTop: 20 }}>{number}</div>}
          {line && <div style={{ display: "flex", fontSize: 30, lineHeight: 1.3, marginTop: 10 }}>{line}</div>}
          {tag && <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 30, marginTop: 14 }}><div style={{ width: 22, height: 22, background: tag.color ?? COLOR[verdict(tag.cents ?? 0)] }} />{tag.text}</div>}
        </div>
        <div style={{ display: "flex" }}><div style={{ display: "flex", background: "#00573f", color: "#fff", borderRadius: 12, padding: "10px 20px", fontSize: 26 }}>Where’s My Bridge?</div></div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {right && <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 540 }}><img src={right} alt="" width={picture ? 540 : 470} height={picture ? 630 : 200} style={{ objectFit: picture ? "cover" : "contain" }} /></div>}
    </div>,
    { ...size, fonts: [{ name: "Serif", data: serif, weight: 400 }, { name: "Sans", data: sans, weight: 500 }] });
}
