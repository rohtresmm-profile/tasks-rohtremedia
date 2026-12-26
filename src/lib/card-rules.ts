// Card field rules, shared by the card panel (live messages while typing) and
// the server actions (the real check). The database checks the same limits
// again (migrations 20261128120000 and 20261130150000).
//
// Sources (verified, see docs/history/RESEARCH_REPORT.md):
// - YouTube title: max 100 characters, no < or > (developers.google.com/youtube/v3/docs/videos)
// - YouTube description: max 5,000 characters and 5,000 bytes (same page; support.google.com/youtube/answer/57404)
// - Frame.io share links: forms seen 2026-11-30 on a real link from the owner
//   (https://f.io/rAblpNlu -> https://next.frame.io/share/<uuid>[/view/<uuid>]).

export const TITLE_MAX = 100;
export const DESCRIPTION_MAX = 5000;
export const SCRIPT_MAX = 200_000;
export const WORDS_PER_MINUTE = 150; // spoken voice-over pace used for the read-time estimate (our assumption)

export function titleProblem(v: string): string | null {
  const t = v.trim();
  if (!t) return null; // empty is allowed for B and C
  if (t.length > TITLE_MAX) return `Too long: ${t.length} of ${TITLE_MAX} characters.`;
  if (/[<>]/.test(t)) return "YouTube titles cannot contain < or >.";
  return null;
}

export const byteLength = (s: string) => new TextEncoder().encode(s).length;

export function descriptionProblem(v: string): string | null {
  if (v.length > DESCRIPTION_MAX) return `Too long: ${v.length.toLocaleString("en-IN")} of 5,000 characters.`;
  const bytes = byteLength(v);
  if (bytes > DESCRIPTION_MAX) return `Too long for YouTube: ${bytes.toLocaleString("en-IN")} of 5,000 bytes (emoji and some letters count as 2 to 4 bytes).`;
  return null;
}

export function scriptStats(v: string): { words: number; minutes: number } {
  const words = v.trim() ? v.trim().split(/\s+/).length : 0;
  return { words, minutes: words ? Math.max(1, Math.round(words / WORDS_PER_MINUTE)) : 0 };
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const FRAMEIO_SHORT = /^https:\/\/f\.io\/[A-Za-z0-9]{6,16}$/;
const FRAMEIO_FULL = new RegExp(`^https://next\\.frame\\.io/share/${UUID}(/view/${UUID})?$`);

/** Checks a pasted Frame.io link. Returns the cleaned link or the reason it cannot be used. */
export function checkFrameio(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  let v = raw.trim();
  if (!v) return { ok: false, error: "Paste the Frame.io share link." };
  if (/^(f\.io|next\.frame\.io)\//i.test(v)) v = `https://${v}`;
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return { ok: false, error: "That is not a link. Paste the full Frame.io share link." };
  }
  if (u.protocol !== "https:") return { ok: false, error: "The link must start with https://." };
  const host = u.hostname.toLowerCase();
  if (host !== "f.io" && !host.endsWith("frame.io")) {
    return { ok: false, error: "This is not a Frame.io link. The render must be shared from Frame.io." };
  }
  // Drop tracking parts (?… and #…) and a trailing slash; the share itself lives in the path.
  const clean = `https://${host}${u.pathname.replace(/\/+$/, "")}`;
  if (host === "f.io") {
    if (FRAMEIO_SHORT.test(clean)) return { ok: true, url: clean };
    return { ok: false, error: "Link too short or cut off: paste the full Frame.io share link, otherwise it can't be posted." };
  }
  if (host === "next.frame.io") {
    if (FRAMEIO_FULL.test(clean.toLowerCase())) return { ok: true, url: clean.toLowerCase() };
    return { ok: false, error: "This Frame.io link is not a share link. Use Share in Frame.io and copy that link." };
  }
  return { ok: false, error: "Use a Frame.io share link (f.io/… or next.frame.io/share/…). Other Frame.io links can't be posted." };
}

const YOUTUBE = /^https:\/\/((www\.|m\.)?youtube\.com\/(watch\?v=|shorts\/)|youtu\.be\/)[A-Za-z0-9_-]{11}$/;

/** Checks a YouTube video link for the "published" field. */
export function checkYouTube(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const v = raw.trim();
  if (!v) return { ok: false, error: "Paste the YouTube video link." };
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return { ok: false, error: "That is not a link." };
  }
  const host = u.hostname.toLowerCase();
  let clean = "";
  if (host === "youtu.be") clean = `https://youtu.be${u.pathname.slice(0, 12)}`;
  else if (/^(www\.|m\.)?youtube\.com$/.test(host)) {
    const id = u.searchParams.get("v");
    if (u.pathname === "/watch" && id) clean = `https://${host}/watch?v=${id}`;
    else if (u.pathname.startsWith("/shorts/")) clean = `https://${host}${u.pathname.slice(0, 19)}`;
  }
  if (clean && YOUTUBE.test(clean)) return { ok: true, url: clean };
  return { ok: false, error: "Use the link of the video itself (youtube.com/watch?v=…, youtu.be/… or youtube.com/shorts/…)." };
}

/** What a card still needs before it may enter the Ready list (same rule as the database). */
export function readyMissing(c: {
  titleChosen: boolean; thumbnailChosen: boolean; description: boolean; render: boolean; copyright: boolean;
}): string[] {
  const m: string[] = [];
  if (!c.titleChosen) m.push("chosen title");
  if (!c.thumbnailChosen) m.push("chosen thumbnail");
  if (!c.description) m.push("description");
  if (!c.render) m.push("Frame.io render link");
  if (!c.copyright) m.push("copyright screenshot");
  return m;
}
