"use server";

// Board, list and card actions (phase 3). They run as the signed-in person,
// so row-level security and the SQL functions from
// 20261130140000_boards_phase3.sql decide what is allowed. These functions
// only check the input and turn database errors into plain words.
// Called from the live board (client) with plain arguments; each returns
// { ok: true } or { ok: false, error }.
import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import { isBgToken } from "@/lib/board-bg";
import { defaultListRows } from "@/lib/board-defaults";
import { checkFrameio, checkYouTube, descriptionProblem, SCRIPT_MAX, titleProblem } from "@/lib/card-rules";
import type { Database } from "@/lib/database.types";
import { supabaseServer } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: string };
type ListKind = Database["public"]["Enums"]["list_kind"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const isPos = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function cleanTitle(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim();
  return t.length >= 1 && t.length <= max ? t : null;
}

/** Database errors in words a person can act on. */
function say(e: { code?: string; message?: string } | null, fallback: string): string {
  if (!e) return fallback;
  if (e.code === "42501" || e.code === "P0002" || e.code === "22023" || e.code === "P0001") return e.message ?? fallback; // our own messages
  if (e.code === "23514") return "That text is not allowed here (check the length and remove < or >).";
  if (e.code === "23505") return "There can only be one Ready list and one Done list per board.";
  return fallback;
}

async function boardPathOf(boardId: string): Promise<string | null> {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("boards").select("code").eq("id", boardId).maybeSingle();
  return data ? `/b/${data.code}` : null;
}
async function refresh(boardId: string) {
  const path = await boardPathOf(boardId);
  if (path) revalidatePath(path);
  revalidatePath("/boards");
}

async function logActivity(boardId: string, cardId: string | null, action: string, data: Record<string, string>) {
  const me = await requireMe();
  const supabase = await supabaseServer();
  await supabase.from("activity").insert({ board_id: boardId, card_id: cardId, actor_id: me.id, action, data });
}

// ================================================================ cards
export async function createCard(listId: string, title: string): Promise<Result> {
  await requireMe();
  const t = cleanTitle(title, 100);
  if (!isId(listId)) return { ok: false, error: "Pick a list." };
  if (!t) return { ok: false, error: "A card title needs 1 to 100 characters." };
  if (/[<>]/.test(t)) return { ok: false, error: "YouTube titles cannot contain < or >." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("create_card", { p_list: listId, p_title: t });
  if (error || !data) return { ok: false, error: say(error, "Could not add the card.") };
  await refresh(data.board_id);
  return { ok: true };
}

export async function moveCard(cardId: string, listId: string, position: number, rebalance = false): Promise<Result> {
  await requireMe();
  if (!isId(cardId) || !isId(listId) || !isPos(position)) return { ok: false, error: "That move did not make sense; the board was refreshed." };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("move_card", { p_card: cardId, p_list: listId, p_position: position });
  if (error) return { ok: false, error: say(error, "Could not move the card.") };
  if (rebalance) await supabase.rpc("rebalance_list", { p_list: listId });
  const { data: card } = await supabase.from("cards").select("board_id").eq("id", cardId).maybeSingle();
  if (card) await refresh(card.board_id);
  return { ok: true };
}

export async function renameCard(cardId: string, title: string): Promise<Result> {
  await requireMe();
  const t = cleanTitle(title, 100);
  if (!isId(cardId)) return { ok: false, error: "Unknown card." };
  if (!t) return { ok: false, error: "A card title needs 1 to 100 characters." };
  if (/[<>]/.test(t)) return { ok: false, error: "YouTube titles cannot contain < or >." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("cards").update({ title_a: t }).eq("id", cardId).select("board_id").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "You cannot edit this card.") };
  // Phase 4.7C: the database logs this change (trigger), with old and new values.
  await refresh(data.board_id);
  return { ok: true };
}

export async function setCardArchived(cardId: string, archive: boolean): Promise<Result> {
  await requireMe();
  if (!isId(cardId)) return { ok: false, error: "Unknown card." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from("cards")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", cardId)
    .select("board_id")
    .maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "You cannot archive this card.") };
  // Phase 4.7C: the database logs this change (trigger), with old and new values.
  await refresh(data.board_id);
  return { ok: true };
}

// ================================================================ lists (managers and admins)
export async function createList(boardId: string, name: string): Promise<Result> {
  await requireMe();
  const n = cleanTitle(name, 60);
  if (!isId(boardId)) return { ok: false, error: "Unknown board." };
  if (!n) return { ok: false, error: "A list name needs 1 to 60 characters." };
  const supabase = await supabaseServer();
  const { data: last } = await supabase
    .from("lists").select("position").eq("board_id", boardId).is("archived_at", null)
    .order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("lists").insert({ board_id: boardId, name: n, position: (last?.position ?? 0) + 1024 });
  if (error) return { ok: false, error: say(error, "Only managers can add lists.") };
  await logActivity(boardId, null, "list.create", { list: n });
  await refresh(boardId);
  return { ok: true };
}

export async function renameList(listId: string, name: string): Promise<Result> {
  await requireMe();
  const n = cleanTitle(name, 60);
  if (!isId(listId)) return { ok: false, error: "Unknown list." };
  if (!n) return { ok: false, error: "A list name needs 1 to 60 characters." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("lists").update({ name: n }).eq("id", listId).select("board_id").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "Only managers can rename lists.") };
  await refresh(data.board_id);
  return { ok: true };
}

export async function moveList(listId: string, position: number, rebalance = false): Promise<Result> {
  await requireMe();
  if (!isId(listId) || !isPos(position)) return { ok: false, error: "That move did not make sense; the board was refreshed." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("lists").update({ position }).eq("id", listId).select("board_id").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "Only managers can reorder lists.") };
  if (rebalance) await supabase.rpc("rebalance_lists", { p_board: data.board_id });
  await refresh(data.board_id);
  return { ok: true };
}

/** Marks a list as the board's Ready list, Done list, or a normal list. Only one of each per board. */
export async function setListKind(listId: string, kind: ListKind): Promise<Result> {
  await requireMe();
  if (!isId(listId) || !["normal", "ready", "done"].includes(kind)) return { ok: false, error: "Unknown list type." };
  const supabase = await supabaseServer();
  const { data: list } = await supabase.from("lists").select("board_id, name").eq("id", listId).maybeSingle();
  if (!list) return { ok: false, error: "Unknown list." };
  if (kind !== "normal") {
    // free the flag from whichever list has it now
    await supabase.from("lists").update({ kind: "normal" }).eq("board_id", list.board_id).eq("kind", kind).neq("id", listId);
  }
  const { data, error } = await supabase.from("lists").update({ kind }).eq("id", listId).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "Only managers can change list types.") };
  await logActivity(list.board_id, null, "list.kind", { list: list.name, kind });
  await refresh(list.board_id);
  return { ok: true };
}

export async function archiveList(listId: string): Promise<Result> {
  await requireMe();
  if (!isId(listId)) return { ok: false, error: "Unknown list." };
  const supabase = await supabaseServer();
  const { count } = await supabase.from("cards").select("id", { count: "exact", head: true }).eq("list_id", listId).is("archived_at", null);
  if ((count ?? 0) > 0) return { ok: false, error: "Move or archive its cards first; only empty lists can be archived." };
  const { data, error } = await supabase
    .from("lists").update({ archived_at: new Date().toISOString(), kind: "normal" }).eq("id", listId).select("board_id, name").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "Only managers can archive lists.") };
  await logActivity(data.board_id, null, "list.archive", { list: data.name });
  await refresh(data.board_id);
  return { ok: true };
}

/** The usual video pipeline, for a board with no lists yet. */
export async function addDefaultLists(boardId: string): Promise<Result> {
  await requireMe();
  if (!isId(boardId)) return { ok: false, error: "Unknown board." };
  const supabase = await supabaseServer();
  const { count } = await supabase.from("lists").select("id", { count: "exact", head: true }).eq("board_id", boardId).is("archived_at", null);
  if ((count ?? 0) > 0) return { ok: false, error: "This board already has lists." };
  const { error } = await supabase.from("lists").insert(defaultListRows(boardId));
  if (error) return { ok: false, error: say(error, "Only managers can add lists.") };
  await logActivity(boardId, null, "list.defaults", {});
  await refresh(boardId);
  return { ok: true };
}


// ================================================================ video card sections (phase 4)
type Abc = Database["public"]["Enums"]["option_abc"];
type CardPatch = Database["public"]["Tables"]["cards"]["Update"];

async function patchCard(cardId: string, patch: CardPatch, section: string): Promise<Result> {
  await requireMe();
  if (!isId(cardId)) return { ok: false, error: "Unknown card." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("cards").update(patch).eq("id", cardId).select("board_id").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "You cannot edit this card.") };
  // Phase 4.7C: titles, description, render and published links are logged by the database (trigger).
  if (section === "script") await logActivity(data.board_id, cardId, "card.edit", { section });
  await refresh(data.board_id);
  return { ok: true };
}

export async function saveTitles(cardId: string, a: string, b: string, c: string, chosen: Abc): Promise<Result> {
  const t = { a: a.replace(/\s+/g, " ").trim(), b: b.replace(/\s+/g, " ").trim(), c: c.replace(/\s+/g, " ").trim() };
  if (!t.a) return { ok: false, error: "Title A is required." };
  for (const [k, v] of Object.entries(t)) {
    const p = titleProblem(v);
    if (p) return { ok: false, error: `Title ${k.toUpperCase()}: ${p}` };
  }
  if (!["a", "b", "c"].includes(chosen) || !t[chosen]) return { ok: false, error: "Pick a title that is filled in." };
  return patchCard(cardId, { title_a: t.a, title_b: t.b || null, title_c: t.c || null, title_chosen: chosen }, "titles");
}

export async function saveDescription(cardId: string, text: string): Promise<Result> {
  const v = typeof text === "string" ? text.replace(/\r\n/g, "\n") : "";
  const p = descriptionProblem(v);
  if (p) return { ok: false, error: p };
  return patchCard(cardId, { description: v.trim() ? v : null }, "description");
}

export async function saveScript(cardId: string, text: string): Promise<Result> {
  const v = typeof text === "string" ? text.replace(/\r\n/g, "\n") : "";
  if (v.length > SCRIPT_MAX) return { ok: false, error: "The script is too long (200,000 characters at most)." };
  return patchCard(cardId, { script: v.trim() ? v : null }, "script");
}

/** Asks Frame.io whether a share link exists (same check as saveRender). */
async function frameioAlive(url: string): Promise<{ ok: boolean; note?: string }> {
  try {
    const res = await fetch(url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(6000), cache: "no-store" });
    const loc = res.headers.get("location") ?? "";
    const alive = url.startsWith("https://f.io/")
      ? res.status >= 300 && res.status < 400 && loc.startsWith("https://next.frame.io/share/")
      : res.status < 400;
    await res.body?.cancel();
    return { ok: alive };
  } catch {
    return { ok: true, note: "Saved, but Frame.io could not be reached to double-check the link." };
  }
}

/**
 * Several Frame.io links per card: the first is final_render_url (the main
 * one every check uses), the rest are in render_extra (up to 10).
 */
export async function addRenderLink(cardId: string, url: string): Promise<Result & { note?: string }> {
  await requireMe();
  if (!isId(cardId)) return { ok: false, error: "Unknown card." };
  const c = checkFrameio(url);
  if (!c.ok) return { ok: false, error: c.error };
  const supabase = await supabaseServer();
  const { data: card } = await supabase.from("cards").select("final_render_url, render_extra").eq("id", cardId).maybeSingle();
  if (!card) return { ok: false, error: "You cannot edit this card." };
  const all = [card.final_render_url, ...(card.render_extra ?? [])].filter((u): u is string => Boolean(u));
  if (all.includes(c.url)) return { ok: false, error: "This link is already on the card." };
  if (all.length >= 11) return { ok: false, error: "A card can hold up to 11 Frame.io links." };
  const alive = await frameioAlive(c.url);
  if (!alive.ok) return { ok: false, error: "Frame.io does not know this link (it may be deleted or mistyped). Copy the share link again." };
  const r = card.final_render_url
    ? await patchCard(cardId, { render_extra: [...(card.render_extra ?? []), c.url] }, "render")
    : await patchCard(cardId, { final_render_url: c.url }, "render");
  return r.ok && alive.note ? { ...r, note: alive.note } : r;
}

/** Removes one Frame.io link; if it was the main one, the next link takes its place. */
export async function removeRenderLink(cardId: string, url: string): Promise<Result> {
  await requireMe();
  if (!isId(cardId)) return { ok: false, error: "Unknown card." };
  const supabase = await supabaseServer();
  const { data: card } = await supabase.from("cards").select("final_render_url, render_extra").eq("id", cardId).maybeSingle();
  if (!card) return { ok: false, error: "You cannot edit this card." };
  const all = [card.final_render_url, ...(card.render_extra ?? [])].filter((u): u is string => Boolean(u) && u !== url);
  return patchCard(cardId, { final_render_url: all[0] ?? null, render_extra: all.slice(1) }, "render");
}

export async function savePublished(cardId: string, url: string): Promise<Result> {
  if (!url.trim()) return patchCard(cardId, { published_url: null }, "published");
  const c = checkYouTube(url);
  if (!c.ok) return { ok: false, error: c.error };
  return patchCard(cardId, { published_url: c.url }, "published");
}

// ================================================================ board background
/** Saves a background token (colour, gradient or preset); null = default colour. Managers and admins. */
export async function setBoardBackground(boardId: string, token: string | null): Promise<Result> {
  await requireMe();
  if (!isId(boardId)) return { ok: false, error: "Unknown board." };
  if (token !== null && !isBgToken(token)) return { ok: false, error: "That background is not available." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("boards").update({ background: token }).eq("id", boardId).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "Only managers can change the background.") };
  await logActivity(boardId, null, "board.background", { background: token ?? "default" });
  await refresh(boardId);
  return { ok: true };
}
