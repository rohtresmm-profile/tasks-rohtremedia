import "server-only";

// Phase 7: how the API (and webhooks' follow-up reads) describe boards, lists
// and cards. Files come with signed links that work for at least an hour
// (url_expires_at); ask again for fresh links.
import { cardCode } from "@/lib/card-code";
import { r2Ready, viewR2 } from "@/lib/r2";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ApiError } from "./server";

type Abc = "a" | "b" | "c";
type Person = { id: string; name: string; email: string } | null;

const HOUR = 3600 * 1000;
/** viewR2 links are valid until at least the end of the next hour. */
const linkExpiry = () => new Date(Math.floor(Date.now() / HOUR) * HOUR + 2 * HOUR).toISOString();

const CARD_SELECT = `id, number, board_id, list_id, position, title_a, title_b, title_c, title_chosen, thumbnail_chosen, description, script,
  final_render_url, render_extra, published_url, due_at, completed_at, archived_at, created_at, updated_at, done_at, expires_at, expiry_reason, keep_count,
  boards(id, code, name), lists(id, name, kind),
  attachments(id, slot, is_current, deleted_at, storage_key, file_name, mime, bytes, width, height, duration_s, uploaded_at),
  card_labels(board_labels(id, name, color)),
  card_members(user:profiles!card_members_user_id_fkey(id, name, email)),
  card_links(id, kind, title, url, position),
  checklists(id, title, position, checklist_items(id, text, done, position, due_at)),
  card_field_values(value_text, value_number, value_date, value_bool, custom_fields(id, name, type), custom_field_options(name), member:profiles!card_field_values_member_id_fkey(id, name, email))`;

type FileRow = { id: string; slot: string; is_current: boolean; deleted_at: string | null; storage_key: string; file_name: string; mime: string; bytes: number; width: number | null; height: number | null; duration_s: number | null; uploaded_at: string };

const fileJson = (f: FileRow) => ({
  id: f.id, name: f.file_name, mime: f.mime, bytes: f.bytes,
  ...(f.width ? { width: f.width, height: f.height } : {}),
  ...(f.duration_s ? { duration_s: Number(f.duration_s) } : {}),
  uploaded_at: f.uploaded_at,
  url: r2Ready() ? viewR2(f.storage_key, f.file_name) : null,
  download_url: r2Ready() ? viewR2(f.storage_key, f.file_name, true) : null,
});

/** The full card, as GET /api/v1/cards/{id} returns it. */
export async function cardJson(cardId: string) {
  const db = supabaseAdmin();
  const { data: c } = await db.from("cards").select(CARD_SELECT).eq("id", cardId).maybeSingle();
  if (!c) throw new ApiError(404, "not_found", "Card not found.");
  const { data: missing } = await db.rpc("card_missing", { p_card: cardId });

  const board = c.boards as unknown as { id: string; code: string; name: string };
  const list = c.lists as unknown as { id: string; name: string; kind: string };
  const files = ((c.attachments ?? []) as FileRow[]).filter((f) => !f.deleted_at && f.is_current)
    .sort((a, b) => a.uploaded_at.localeCompare(b.uploaded_at));
  const slot = (s: string) => files.filter((f) => f.slot === s).map(fileJson);
  const thumb = (s: Abc) => slot(`thumb_${s}`)[0] ?? null;
  const titles = { a: c.title_a, b: c.title_b, c: c.title_c };
  const chosen = c.title_chosen as Abc | null;
  const todo = (missing ?? []) as string[];

  return {
    id: c.id,
    code: cardCode(board.code, c.number),
    number: c.number,
    path: `/b/${board.code}?card=${c.number}`,
    board: { id: board.id, code: board.code, name: board.name },
    list: { id: list.id, name: list.name, kind: list.kind },
    position: c.position,
    title: { ...titles, chosen, text: chosen ? titles[chosen] : c.title_a },
    thumbnail: { a: thumb("a"), b: thumb("b"), c: thumb("c"), chosen: c.thumbnail_chosen },
    description: c.description ?? "",
    script: c.script ?? "",
    audio: slot("audio"),
    copyright: slot("copyright"),
    files: slot("file"),
    to_sort: slot("to_sort"),
    url_expires_at: linkExpiry(),
    final_render_url: c.final_render_url,
    final_render_links: [c.final_render_url, ...(c.render_extra ?? [])].filter(Boolean),
    published_url: c.published_url,
    links: (c.card_links ?? []).sort((a, b) => a.position - b.position).map((l) => ({ id: l.id, kind: l.kind, title: l.title, url: l.url })),
    labels: (c.card_labels ?? []).map((l) => (l.board_labels as unknown as { id: string; name: string; color: string } | null)).filter(Boolean),
    members: (c.card_members ?? []).map((m) => m.user as unknown as Person).filter(Boolean),
    checklists: (c.checklists ?? []).sort((a, b) => a.position - b.position).map((cl) => ({
      id: cl.id, title: cl.title,
      items: (cl.checklist_items ?? []).sort((a, b) => a.position - b.position).map((i) => ({ id: i.id, text: i.text, done: i.done, due_at: i.due_at })),
    })),
    custom_fields: (c.card_field_values ?? []).map((v) => {
      const f = v.custom_fields as unknown as { id: string; name: string; type: string } | null;
      const opt = v.custom_field_options as unknown as { name: string } | null;
      const who = v.member as unknown as Person;
      return f ? { id: f.id, name: f.name, type: f.type, value: opt?.name ?? who ?? v.value_text ?? v.value_number ?? v.value_date ?? v.value_bool } : null;
    }).filter(Boolean),
    status: {
      ready_to_publish: todo.length === 0,
      missing: todo,
      in_ready_list: list.kind === "ready",
      completed_at: c.completed_at,
      archived_at: c.archived_at,
      done_at: c.done_at,
      expires_at: c.expires_at,
      expiry_reason: c.expiry_reason,
    },
    due_at: c.due_at,
    created_at: c.created_at,
    updated_at: c.updated_at,
  };
}

/** The short card used in list answers. */
export const CARD_BRIEF = "id, number, list_id, position, title_a, title_b, title_c, title_chosen, due_at, completed_at, published_url, updated_at";
export function cardBrief(code: string, c: { id: string; number: number; list_id: string; position: number; title_a: string | null; title_b: string | null; title_c: string | null; title_chosen: string | null; due_at: string | null; completed_at: string | null; published_url: string | null; updated_at: string }) {
  const t = { a: c.title_a, b: c.title_b, c: c.title_c } as Record<string, string | null>;
  return {
    id: c.id, code: cardCode(code, c.number), number: c.number, list_id: c.list_id, position: c.position,
    title: (c.title_chosen ? t[c.title_chosen] : null) ?? c.title_a,
    due_at: c.due_at, completed_at: c.completed_at, published_url: c.published_url, updated_at: c.updated_at,
  };
}

/** Phase 7B: the activity log of a card or a board, newest first. ?since=ISO&limit=1..200 (default 100). */
export async function activityList(request: Request, where: { card?: string; board?: string }) {
  const sp = new URL(request.url).searchParams;
  const limit = Math.min(200, Math.max(1, Number(sp.get("limit")) || 100));
  const since = sp.get("since");
  if (since && Number.isNaN(Date.parse(since))) throw new ApiError(400, "invalid", "since must be an ISO date and time.");
  let q = supabaseAdmin().from("activity")
    .select("id, action, data, at, card_id, actor:profiles!activity_actor_id_fkey(id, name)")
    .order("at", { ascending: false }).limit(limit);
  if (where.card) q = q.eq("card_id", where.card);
  if (where.board) q = q.eq("board_id", where.board);
  if (since) q = q.gt("at", new Date(since).toISOString());
  const { data } = await q;
  return data ?? [];
}
