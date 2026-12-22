import type { Metadata } from "next";
import { Instrument_Sans, Newsreader } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { REPO } from "@/components/ui";
import { generatedAt } from "@/lib/data";
import { SITE } from "@/lib/site";
import "./globals.css";

const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font", display: "swap" });
const serif = Newsreader({ subsets: ["latin"], variable: "--serif", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Where's My Bridge? How efficiently government spends", template: "%s | Where's My Bridge?" },
  description: "Independent analysis of how efficiently American governments spend, from whole states and agencies down to single projects.",
  openGraph: { type: "website", siteName: "Where's My Bridge?" },
  twitter: { card: "summary_large_image" },
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        {children}
        <footer className="wrap">
          Data refreshed {new Date(generatedAt + "T00:00:00Z").toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" })}. Independent project, not a government site.{" "}
          <Link href="/about">How it works</Link> · <Link href="/developers">Free API</Link> · <a href={REPO}>Source code</a> · <Link href="/credits">Photo credits</Link>
          <br />Design inspired by, and with thanks to, <a href="https://artificialanalysis.ai">Artificial Analysis</a>. We aren&rsquo;t affiliated with them or with any agency whose emblem appears here.
        </footer>
      </body>
    </html>
  );
}
