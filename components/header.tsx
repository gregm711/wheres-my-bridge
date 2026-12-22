import Link from "next/link";
import { REPO } from "./ui";

export const Header = () => (
  <header className="top"><div className="wrap">
    <Link className="brand" href="/">Where&rsquo;s My Bridge?</Link>
    <nav className="pills" aria-label="Main"><Link href="/">Value</Link><Link href="/worth-it">Worth it?</Link><Link href="/projects">Projects</Link><Link href="/standings">Promises</Link><Link href="/public-private">Public vs. private</Link><Link href="/about">How it works</Link><Link href="/developers">API</Link></nav>
    <a className="gh" href={REPO}>GitHub</a>
  </div></header>
);
