// Detects what a pasted link points to, for the card's Attachments section.
// Safe for the browser and the server (no network here).

export type LinkProvider = "youtube" | "frameio" | "other";
export type LinkKind = "video" | "short" | "link";
export type LinkInfo =
  | { ok: true; url: string; host: string; provider: LinkProvider; kind: LinkKind }
  | { ok: false; error: string };

const YT_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"]);
const isFrameioHost = (h: string) => h === "f.io" || h === "frame.io" || h.endsWith(".frame.io");

export function detectLink(raw: string): LinkInfo {
  let v = raw.trim();
  if (!v) return { ok: false, error: "Paste a link." };
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = `https://${v}`; // "youtu.be/abc" works too
  let u: URL;
  try { u = new URL(v); } catch { return { ok: false, error: "That does not look like a link." }; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ok: false, error: "Only web links (https://…) can be attached." };
  if (!u.hostname.includes(".")) return { ok: false, error: "That does not look like a link." };
  if (u.href.length > 2000) return { ok: false, error: "That link is too long." };
  const host = u.hostname.toLowerCase();
  if (YT_HOSTS.has(host)) {
    return { ok: true, url: u.href, host, provider: "youtube", kind: u.pathname.startsWith("/shorts/") ? "short" : "video" };
  }
  if (isFrameioHost(host)) return { ok: true, url: u.href, host, provider: "frameio", kind: "video" };
  return { ok: true, url: u.href, host, provider: "other", kind: "link" };
}

export const isFrameioUrl = (url: string) => { try { return isFrameioHost(new URL(url).hostname.toLowerCase()); } catch { return false; } };

export function providerOf(url: string): LinkProvider {
  const d = detectLink(url);
  return d.ok ? d.provider : "other";
}

export const PROVIDER_NAME: Record<LinkProvider, string> = { youtube: "YouTube", frameio: "Frame.io", other: "Link" };
