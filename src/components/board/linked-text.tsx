"use client";

// Plain text with its links shown as chips (logo + real title), like Trello's
// smart links. Only the display changes: the saved text stays exactly as typed
// (the description is sent to YouTube as is).
import { Fragment, useEffect, useState } from "react";
import { lookupLinkTitles } from "@/app/(app)/b/phase46-actions";
import { providerOf } from "@/lib/link-kind";
import { ProviderLogo } from "./card-sections";

const URL_RE = /https?:\/\/[^\s<>"']+/g;
const TRAILING = /[.,;:!?)\]}]+$/; // "see https://x.com/a." keeps the dot as text

// Titles already looked up in this browser tab.
const titleCache = new Map<string, string>();

type Piece = { text: string } | { url: string; tail: string };

function split(text: string): Piece[] {
  const out: Piece[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const raw = m[0];
    const tail = raw.match(TRAILING)?.[0] ?? "";
    const url = tail ? raw.slice(0, -tail.length) : raw;
    if (m.index! > last) out.push({ text: text.slice(last, m.index) });
    out.push({ url, tail });
    last = m.index! + raw.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

const short = (url: string) => {
  try {
    const u = new URL(url);
    const path = u.pathname === "/" ? "" : u.pathname;
    const s = `${u.hostname.replace(/^www\./, "")}${path}`;
    return s.length > 48 ? `${s.slice(0, 47)}…` : s;
  } catch { return url; }
};

export function LinkedText({ text }: { text: string }) {
  const pieces = split(text);
  const [, force] = useState(0);
  const wanted = pieces
    .filter((p): p is { url: string; tail: string } => "url" in p)
    .map((p) => p.url)
    .filter((u) => providerOf(u) !== "other" && !titleCache.has(u));
  const key = wanted.join(" ");

  useEffect(() => {
    if (!key) return;
    let alive = true;
    const urls = key.split(" ");
    void lookupLinkTitles(urls).then((found) => {
      for (const u of urls) titleCache.set(u, found[u] ?? "");
      if (alive) force((n) => n + 1);
    }).catch(() => {});
    return () => { alive = false; };
  }, [key]);

  return (
    <>
      {pieces.map((p, i) => ("text" in p ? <Fragment key={i}>{p.text}</Fragment> : (
        <Fragment key={i}>
          <a className="lchip" href={p.url} target="_blank" rel="noopener noreferrer" title={p.url} onClick={(e) => e.stopPropagation()}>
            <ProviderLogo url={p.url} size={16} />
            <span>{titleCache.get(p.url) || short(p.url)}</span>
          </a>
          {p.tail}
        </Fragment>
      )))}
    </>
  );
}
