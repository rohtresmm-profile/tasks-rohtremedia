import "server-only";

// Phase 7: which card fields the API may write, and their checks. The database
// checks again (public.api_card, table constraints, Ready-to-publish gate).
import { ApiError } from "./server";

const TEXT = ["title", "title_a", "title_b", "title_c"] as const;
const ABC = ["title_chosen", "thumbnail_chosen"] as const;
const URLS = ["final_render_url", "published_url"] as const;
export const PATCH_FIELDS = [...TEXT, ...ABC, ...URLS, "description", "due_at", "completed"] as const;

// Same rules as the database (cards_final_render_url_check, cards_published_url_check).
export const FRAME_IO = /^https:\/\/(f\.io\/[A-Za-z0-9]{6,16}|next\.frame\.io\/share\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\/view\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?)$/;
export const YOUTUBE = /^https:\/\/((www\.|m\.)?youtube\.com\/(watch\?v=|shorts\/)|youtu\.be\/)[A-Za-z0-9_-]{11}$/;
const URL_RULE: Record<string, [RegExp, string]> = {
  final_render_url: [FRAME_IO, "final_render_url must be a Frame.io share link (https://f.io/... or https://next.frame.io/share/...)."],
  published_url: [YOUTUBE, "published_url must be a YouTube video link (https://www.youtube.com/watch?v=<11 characters>, /shorts/ or youtu.be)."],
};

/** Checks a PATCH (or create) body; returns only known fields. Unknown fields are refused. */
export function patchArgs(body: Record<string, unknown>, ignore: string[] = []): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(body)) {
    if (ignore.includes(k)) continue;
    if (!(PATCH_FIELDS as readonly string[]).includes(k)) {
      throw new ApiError(400, "invalid", `Unknown field "${k}". Fields: ${PATCH_FIELDS.join(", ")}.`);
    }
    if ((TEXT as readonly string[]).includes(k)) {
      // (a chosen title cannot be emptied: the database refuses it, see dbError)
      if (v !== null && (typeof v !== "string" || v.length > 200)) throw new ApiError(400, "invalid", `${k} must be text of 200 characters or less, or null.`);
    } else if ((ABC as readonly string[]).includes(k)) {
      if (v !== null && !["a", "b", "c"].includes(v as string)) throw new ApiError(400, "invalid", `${k} must be "a", "b", "c" or null.`);
    } else if ((URLS as readonly string[]).includes(k)) {
      const [re, msg] = URL_RULE[k];
      if (v !== null && (typeof v !== "string" || !re.test(v.trim()))) throw new ApiError(400, "invalid", msg);
    } else if (k === "description") {
      if (v !== null && (typeof v !== "string" || v.length > 10000)) throw new ApiError(400, "invalid", "description must be text of 10,000 characters or less.");
    } else if (k === "due_at") {
      if (v !== null && (typeof v !== "string" || Number.isNaN(Date.parse(v)))) throw new ApiError(400, "invalid", "due_at must be an ISO date and time (2026-12-20T18:00:00+05:30) or null.");
    } else if (k === "completed") {
      if (typeof v !== "boolean") throw new ApiError(400, "invalid", "completed must be true or false.");
    }
    out[k] = v;
  }
  return out;
}
