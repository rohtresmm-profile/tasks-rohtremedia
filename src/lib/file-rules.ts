// What each file slot on a card accepts (Phase 5). Used by the browser before
// uploading and by the server before signing; the database checks again
// (attachments_check in 20261209100000_file_uploads.sql).

export type UploadSlot = "thumb_a" | "thumb_b" | "thumb_c" | "audio" | "copyright" | "file";

const MB = 1024 * 1024;
const IMAGE = { "jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png" } as Record<string, string>;
// Copyright screenshots: any common image format (phones save HEIC).
const ANY_IMAGE = {
  ...IMAGE, "jfif": "image/jpeg", "webp": "image/webp", "gif": "image/gif", "heic": "image/heic", "heif": "image/heif",
  "avif": "image/avif", "bmp": "image/bmp", "tif": "image/tiff", "tiff": "image/tiff",
} as Record<string, string>;
const AUDIO = {
  "mp3": "audio/mpeg", "wav": "audio/wav", "m4a": "audio/mp4", "ogg": "audio/ogg", "oga": "audio/ogg",
  "opus": "audio/opus", "aac": "audio/aac", "flac": "audio/flac",
} as Record<string, string>;
const VIDEO_EXT = /^(mp4|mov|m4v|mkv|avi|webm|wmv|flv|mpg|mpeg|3gp|mxf|prores)$/;

export const SLOT_RULES: Record<UploadSlot, { label: string; maxBytes: number; accept: string; types: string }> = {
  thumb_a: { label: "Thumbnail A", maxBytes: 10 * MB, accept: ".jpg,.jpeg,.png,image/jpeg,image/png", types: "JPG or PNG" },
  thumb_b: { label: "Thumbnail B", maxBytes: 10 * MB, accept: ".jpg,.jpeg,.png,image/jpeg,image/png", types: "JPG or PNG" },
  thumb_c: { label: "Thumbnail C", maxBytes: 10 * MB, accept: ".jpg,.jpeg,.png,image/jpeg,image/png", types: "JPG or PNG" },
  copyright: { label: "Copyright screenshot", maxBytes: 20 * MB, accept: "image/*,.heic,.heif,.jfif,.avif,.tif,.tiff", types: "JPG, PNG, WebP, HEIC or any image" },
  audio: { label: "Voice-over", maxBytes: 30 * MB, accept: ".mp3,.wav,.m4a,.ogg,.oga,.opus,.aac,.flac,audio/*", types: "MP3, WAV, M4A, OGG, AAC or FLAC" },
  file: { label: "File", maxBytes: 250 * MB, accept: "", types: "Any file except video" },
};

export const THUMB_MIN_WIDTH = 640; // YouTube's minimum thumbnail width

/** Slots that hold one current file (a new upload replaces the old one). The rest hold many. */
export const SINGLE_SLOTS: UploadSlot[] = ["thumb_a", "thumb_b", "thumb_c"];

/** Shown when someone tries to upload a video file. */
export const videoRefusal = (name: string) =>
  `"${name}" was not uploaded. Video files cannot be stored in Rohtrello; all videos are kept on Frame.io. Upload the video to Frame.io, then paste its share link under Attachments or Final render.`;

/** True for video files, which stay on Frame.io. */
export const isVideoFile = (name: string, type: string) => /^video\//i.test(type) || VIDEO_EXT.test(extOf(name));

/** Image types a browser can draw (HEIC and TIFF usually cannot). */
export const canPreviewImage = (mime: string) => /^image\/(jpeg|png|webp|gif|avif|bmp)$/.test(mime);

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
    if (isVideoFile(name, type)) return { ok: false, error: videoRefusal(name) };
    const mime = /^[\w.+-]+\/[\w.+-]+$/.test(type) ? type.toLowerCase() : "application/octet-stream";
    return { ok: true, mime, ext };
  }
  if (isVideoFile(name, type)) return { ok: false, error: videoRefusal(name) };
  const table = slot === "audio" ? AUDIO : slot === "copyright" ? ANY_IMAGE : IMAGE;
  const mime = table[ext];
  if (!mime) return { ok: false, error: `${name}: ${rule.label.toLowerCase()} must be ${rule.types}.` };
  return { ok: true, mime, ext };
}

/** 75.4 -> "1:15" */
export function fmtDuration(s: number): string {
  const t = Math.round(s);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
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
  duration: number | null; // seconds, audio only
  by: string;
  at: string;
  view: string;      // signed link, opens in the browser
  download: string;  // signed link, saves the file
};
