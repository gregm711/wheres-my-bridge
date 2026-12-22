import type { Metadata } from "next";
import { Header } from "@/components/header";
import { credits } from "@/lib/art";

export const metadata: Metadata = { title: "Photo credits" };
export default function Page() {
  return <><Header /><main id="main" className="wrap prose"><h1>Photo credits</h1>
    <p>Photos, flags and emblems come from Wikimedia Commons, resized and sometimes cropped. Emblems identify each agency and don&rsquo;t mean it endorses this site.</p>
    {(["photos", "flags", "teams"] as const).map((k) => <section key={k}><h2>{{ photos: "Photos", flags: "Flags", teams: "Emblems" }[k]}</h2><ul>
      {[...new Map(Object.values(credits[k]).map((c) => [c.page, c])).values()].map((c) => <li key={c.page}><a href={c.page}>{c.title.replace(/\.\w+$/, "")}</a>{c.author && ` by ${c.author}`}, {c.licenseUrl ? <a href={c.licenseUrl}>{c.license}</a> : c.license}</li>)}
    </ul></section>)}
    <p>Country flags on the comparison charts are from <a href="https://github.com/lipis/flag-icons">flag-icons</a>, MIT license. Fonts: Newsreader and Instrument Sans, SIL Open Font License.</p>
  </main></>;
}
