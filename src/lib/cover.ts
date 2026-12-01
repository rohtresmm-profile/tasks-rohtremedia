// Temporary card covers until thumbnails can be uploaded (Phase 5, R2).
// When a card has a cover chosen, it shows the YouTube thumbnail of the
// card's own video: the Published link first, else the first reference video
// or YouTube attachment. The image comes straight from YouTube's thumbnail
// server (i.ytimg.com); nothing is stored. Phase 5 replaces this with the
// uploaded thumbnail A, B or C.

/** The 11-character video id of a YouTube link (watch, youtu.be, shorts, embed, live), or null. */
export function youtubeId(url: string): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = u.searchParams.get("v");
    const m = u.pathname.match(/^\/(shorts|embed|live)\/([^/?#]+)/);
    if (!id && m) id = m[2];
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

/** A preview cover image for the first YouTube link in the list, or null. */
export function previewCover(urls: (string | null | undefined)[]): string | null {
  for (const url of urls) {
    const id = url ? youtubeId(url) : null;
    if (id) return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  }
  return null;
}
