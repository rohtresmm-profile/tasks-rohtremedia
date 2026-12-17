"use server";

// Phase 4.5C: card quick-edit actions (labels, members, cover, due date,
// move anywhere, copy). Run as the signed-in person; the database rules and
// the SQL functions move_card_to_board / copy_card decide what is allowed.
import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import { copyChecklists } from "./phase46-actions";
import type { Database } from "@/lib/database.types";
import { supabaseServer } from "@/lib/supabase/server";
import { REMINDER_MINUTES, REPEATS, type DateMore } from "@/lib/due";

type Result = { ok: true } | { ok: false; error: string };
type Abc = Database["public"]["Enums"]["option_abc"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

function say(e: { code?: string; message?: string } | null, fallback: string) {
  if (e && ["42501", "P0002", "22023", "P0001"].includes(e.code ?? "")) return e.message ?? fallback;
  return fallback;
}

async function cardBoard(cardId: string) {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("cards").select("board_id, boards(code)").eq("id", cardId).maybeSingle();
  return data ? { boardId: data.board_id, code: (data.boards as { code: string } | null)?.code ?? "" } : null;
}
// action null: the database already logged the change (phase 4.7C triggers).
async function done(cardId: string, action: string | null, data: Record<string, string> = {}) {
  const me = await requireMe();
  const b = await cardBoard(cardId);
  if (!b) return;
  const supabase = await supabaseServer();
  if (action) await supabase.from("activity").insert({ board_id: b.boardId, card_id: cardId, actor_id: me.id, action, data });
  revalidatePath(`/b/${b.code}`);
  revalidatePath("/planner");
}

export async function setCardLabel(cardId: string, labelId: string, on: boolean): Promise<Result> {
  await requireMe();
  if (!isId(cardId) || !isId(labelId)) return { ok: false, error: "Unknown label." };
  const supabase = await supabaseServer();
  const { error } = on
    ? await supabase.from("card_labels").upsert({ card_id: cardId, label_id: labelId }, { onConflict: "card_id,label_id" })
    : await supabase.from("card_labels").delete().eq("card_id", cardId).eq("label_id", labelId);
  if (error) return { ok: false, error: "Clients cannot change labels." };
  await done(cardId, null);
  return { ok: true };
}

export async function setCardMember(cardId: string, userId: string, on: boolean): Promise<Result> {
  await requireMe();
  if (!isId(cardId) || !isId(userId)) return { ok: false, error: "Unknown person." };
  const supabase = await supabaseServer();
  const { error } = on
    ? await supabase.from("card_members").upsert({ card_id: cardId, user_id: userId }, { onConflict: "card_id,user_id" })
    : await supabase.from("card_members").delete().eq("card_id", cardId).eq("user_id", userId);
  if (error) return { ok: false, error: "Only people on this board can be added, and clients cannot change members." };
  await done(cardId, null);
  return { ok: true };
}

/** Cover = which thumbnail (A, B or C) is shown; it is the chosen thumbnail. */
export async function setCover(cardId: string, option: Abc | null): Promise<Result> {
  await requireMe();
  if (!isId(cardId) || (option !== null && !["a", "b", "c"].includes(option))) return { ok: false, error: "Pick A, B or C." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("cards").update({ thumbnail_chosen: option }).eq("id", cardId).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "You cannot change this card.") };
  await done(cardId, "card.cover", { cover: option ?? "none" });
  return { ok: true };
}

/** A/B test: the pair that ships. Sets the cover thumbnail and, when that row has a title, the chosen title. */
export async function choosePair(cardId: string, option: Abc): Promise<Result> {
  await requireMe();
  if (!isId(cardId) || !["a", "b", "c"].includes(option)) return { ok: false, error: "Pick A, B or C." };
  const supabase = await supabaseServer();
  const { data: card } = await supabase.from("cards").select("title_a, title_b, title_c").eq("id", cardId).maybeSingle();
  if (!card) return { ok: false, error: "You cannot change this card." };
  const title = option === "a" ? card.title_a : option === "b" ? card.title_b : card.title_c;
  const patch = title?.trim() ? { thumbnail_chosen: option, title_chosen: option } : { thumbnail_chosen: option };
  const { data, error } = await supabase.from("cards").update(patch).eq("id", cardId).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "You cannot change this card.") };
  await done(cardId, "card.cover", { cover: option });
  return { ok: true };
}

export async function setDue(cardId: string, iso: string | null): Promise<Result> {
  await requireMe();
  if (!isId(cardId)) return { ok: false, error: "Unknown card." };
  if (iso !== null && Number.isNaN(new Date(iso).getTime())) return { ok: false, error: "That date is not valid." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("cards").update({ due_at: iso }).eq("id", cardId).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "You cannot change this card.") };
  await done(cardId, null);
  return { ok: true };
}

/** Saves the Dates popup in one go: due date, start date, repeat and reminder (2026-12-17). */
export async function setCardDates(cardId: string, due: string | null, more: DateMore): Promise<Result> {
  await requireMe();
  if (!isId(cardId)) return { ok: false, error: "Unknown card." };
  const bad = (v: string | null) => v !== null && Number.isNaN(new Date(v).getTime());
  if (bad(due) || bad(more.start)) return { ok: false, error: "That date is not valid." };
  if (due && more.start && new Date(more.start) > new Date(due)) return { ok: false, error: "The start date must be on or before the due date." };
  if (!REPEATS.some((r) => r.value === more.repeat)) return { ok: false, error: "Pick how often it repeats." };
  if (more.reminder !== null && !REMINDER_MINUTES.includes(more.reminder)) return { ok: false, error: "Pick a reminder from the list." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("cards")
    .update({ due_at: due, start_at: more.start, due_repeat: due ? more.repeat : "never", due_reminder: more.reminder })
    .eq("id", cardId).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "You cannot change this card.") };
  await done(cardId, null);
  return { ok: true };
}

/** Moves a card to the end of any list on any board you can edit. */
export async function moveCardTo(cardId: string, listId: string): Promise<{ ok: true; code: string; number: number } | { ok: false; error: string }> {
  await requireMe();
  if (!isId(cardId) || !isId(listId)) return { ok: false, error: "Pick a list." };
  const supabase = await supabaseServer();
  const before = await cardBoard(cardId);
  const { data: last } = await supabase.from("cards").select("position").eq("list_id", listId).is("archived_at", null)
    .order("position", { ascending: false }).limit(1).maybeSingle();
  const { data: num, error } = await supabase.rpc("move_card_to_board", { p_card: cardId, p_list: listId, p_position: (last?.position ?? 0) + 1024 });
  if (error || num === null) return { ok: false, error: say(error, "Could not move the card.") };
  const after = await cardBoard(cardId);
  if (before) revalidatePath(`/b/${before.code}`);
  if (after) revalidatePath(`/b/${after.code}`);
  return { ok: true, code: after?.code ?? "", number: num };
}

export async function copyCardTo(cardId: string, listId: string, title: string): Promise<{ ok: true; code: string; number: number } | { ok: false; error: string }> {
  await requireMe();
  const t = title.replace(/\s+/g, " ").trim();
  if (!isId(cardId) || !isId(listId)) return { ok: false, error: "Pick a list." };
  if (t.length > 100 || /[<>]/.test(t)) return { ok: false, error: "Titles have up to 100 characters and no < or >." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("copy_card", { p_card: cardId, p_list: listId, p_title: t });
  if (error || !data) return { ok: false, error: say(error, "Could not copy the card.") };
  await copyChecklists(cardId, data.id); // checklists travel with the copy (text only)
  const b = await cardBoard(data.id);
  if (b) revalidatePath(`/b/${b.code}`);
  return { ok: true, code: b?.code ?? "", number: data.number };
}

export type MoveTarget = { id: string; name: string; code: string; lists: { id: string; name: string; kind: "normal" | "ready" | "done" }[] };

/** Boards (and their lists) you can open, for the Move and Copy pickers. */
export async function loadTargets(): Promise<MoveTarget[]> {
  await requireMe();
  const supabase = await supabaseServer();
  const [{ data: boards }, { data: lists }] = await Promise.all([
    supabase.from("boards").select("id, name, code").is("archived_at", null).order("name"),
    supabase.from("lists").select("id, name, kind, board_id, position").is("archived_at", null).order("position"),
  ]);
  return (boards ?? []).map((b) => ({
    id: b.id,
    name: b.name,
    code: b.code,
    lists: (lists ?? []).filter((l) => l.board_id === b.id).map((l) => ({ id: l.id, name: l.name, kind: l.kind })),
  }));
}
