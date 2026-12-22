"use client";
import { useState } from "react";

/** Post to X or copy the link. The page's preview card does the rest. */
export function Share({ text, url }: { text: string; url: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 2000); } catch { window.prompt("Copy this link", url); } };
  return <p className="share">
    <a href={`https://x.com/intent/post?${new URLSearchParams({ text, url })}`} target="_blank" rel="noopener noreferrer"><svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.2 2h3.4l-7.4 8.5L23 22h-6.8l-5.3-7-6.1 7H1.4l7.9-9.1L1 2h7l4.8 6.4L18.2 2zm-1.2 18h1.9L7.1 3.9h-2L17 20z" /></svg>Share on X</a>
    <button type="button" onClick={copy}>{done ? "Copied" : "Copy link"}</button>
  </p>;
}
