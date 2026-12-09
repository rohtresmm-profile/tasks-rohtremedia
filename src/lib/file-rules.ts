// What each file slot on a card accepts (Phase 5). Used by the browser before
// uploading and by the server before signing; the database checks again
// (attachments_check in 20261209100000_file_uploads.sql).

export type UploadSlot = "thumb_a" | "thumb_b" | "thumb_c" | "audio" | "copyright" | "file";

const MB = 1024 * 1024;
const IMAGE = { "jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png" } as Record<string, string>;
const AUDIO = { "mp3": "audio/mpeg", "wav": "audio/wav", "m4a": "audio/mp4" } as Record<string, string>;
const VIDEO_EXT = /^(mp4|mov|m4v|mkv|avi|webm|wmv|flv|mpg|mpeg|3gp|mxf|prores)$/;

export const SLOT_RULES: Record<UploadSlot, { label: string; maxBytes: number; accept: string; types: string }> = {
  thumb_a: { label: "Thumbnail A", maxBytes: 10 * MB, accept: ".jpg,.jpeg,.png,image/jpeg,image/png", types: "JPG or PNG" },
  thumb_b: { label: "Thumbnail B", maxBytes: 10 * MB, accept: ".jpg,.jpeg,.png,image/jpeg,image/png", types: "JPG or PNG" },
  thumb_c: { label: "Thumbnail C", maxBytes: 10 * MB, accept: ".jpg,.jpeg,.png,image/jpeg,image/png", types: "JPG or PNG" },
  copyright: { label: "Copyright screenshot", maxBytes: 10 * MB, accept: ".jpg,.jpeg,.png,image/jpeg,image/png", types: "JPG or PNG" },
  audio: { label: "Voice-over", maxBytes: 30 * MB, accept: ".mp3,.wav,.m4a,audio/*", types: "MP3, WAV or M4A" },
  file: { label: "File", maxBytes: 250 * MB, accept: "", types: "Any file except video" },
};

export const THUMB_MIN_WIDTH = 640; // YouTube's minimum thumbnail width

export const isUploadSlot = (v: unknown): v is UploadSlot =>
  typeof v === "string" && (v === "thumb_a" || v === "thumb_b" || v === "thumb_c" || v === "audio" || v === "copyright" || v === "file");

export const extOf = (name: string) => {
  const m = /\.([A-Za-z0-9]{1,8})$/.exec(name.trim());
  return m ? m[1].toLowerCase() : "";
};

/** The content type to store, or an error saying why the file does not fit the slot. */
export function checkUpload(slot: UploadSlot, name: string, type: string, bytes: number): { ok: true; mime: string; ext: string } | { ok: false; error: string } {
  const rule = SLOT_RULES[slot];
  const ext = extOf(name);
  if (!Number.isFinite(bytes) || bytes <= 0) return { ok: false, error: `${name || "That file"} is empty.` };
  if (bytes > rule.maxBytes) return { ok: false, error: `${name} is too large: ${rule.label.toLowerCase()} files can be up to ${Math.round(rule.maxBytes / MB)} MB.` };
  if (slot === "file") {
    if (/^video\//i.test(type) || VIDEO_EXT.test(ext)) return { ok: false, error: `${name}: videos stay on Frame.io. Paste the Frame.io link instead.` };
    const mime = /^[\w.+-]+\/[\w.+-]+$/.test(type) ? type.toLowerCase() : "application/octet-stream";
    return { ok: true, mime, ext };
  }
  const table = slot === "audio" ? AUDIO : IMAGE;
  const mime = table[ext];
  if (!mime) return { ok: false, error: `${name}: ${rule.label.toLowerCase()} must be ${rule.types}.` };
  return { ok: true, mime, ext };
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < MB) return `${Math.round(n / 1024)} KB`;
  return `${(n / MB).toFixed(n < 10 * MB ? 1 : 0)} MB`;
}

/** A stored file as the card shows it. */
export type StoredFile = {
  id: string;
  slot: UploadSlot;
  name: string;
  mime: string;
  bytes: number;
  width: number | null;
  height: number | null;
  by: string;
  at: string;
  view: string;      // signed link, opens in the browser
  download: string;  // signed link, saves the file
};
