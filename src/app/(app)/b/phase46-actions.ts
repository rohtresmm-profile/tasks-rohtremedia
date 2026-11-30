"use server";

// Phase 4.6: card sections (Videos and Shorts, Script versions), checklists,
// card complete / template / join, and list actions (colour, pin, sort, copy,
// move). Everything runs as the signed-in person; row-level security from
// 20261130200000_cards_lists_checklists.sql decides what is allowed.
import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import { checkFrameio } from "@/lib/card-rules";
import { supabaseServer } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const LIST_COLORS = ["green", "amber", "orange", "red", "violet", "blue", "teal", "lime", "pink", "slate"];
const KEEP_SCRIPT_VERSIONS = 4; // current + 3 old (owner decision)

function say(e: { code?: string; message?: string } | null, fallback: string) {
  if (e && ["42501", "P0002", "22023", "P0001"].includes(e.code ?? "")) return e.message ?? fallback;
  if (e?.code === "23514") return "That value is not allowed here.";
  return fallback;
}

async function boardOfCard(cardId: string) {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("cards").select("board_id, list_id, position, boards(code)").eq("id", cardId).maybeSingle();
  return data ? { boardId: data.board_id, listId: data.list_id, position: data.position, code: (data.boards as { code: string } | null)?.code ?? "" } : null;
}
async function boardOfList(listId: string) {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("lists").select("board_id, name, boards(code)").eq("id", listId).maybeSingle();
  return data ? { boardId: data.board_id, name: data.name, code: (data.boards as { code: string } | null)?.code ?? "" } : null;
}
async function log(boardId: string, cardId: string | null, action: string, data: Record<string, string> = {}) {
  const me = await requireMe();
  const supabase = await supabaseServer();
  await supabase.from("activity").insert({ board_id: boardId, card_id: cardId, actor_id: me.id, action, data });
}
async function refreshCard(cardId: string, action?: string, data?: Record<string, string>) {
  const b = await boardOfCard(cardId);
  if (!b) return;
  if (action) await log(b.boardId, cardId, action, data);
  revalidatePath(`/b/${b.code}`);
}
async function checklistCard(checklistId: string) {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("checklists").select("card_id").eq("id", checklistId).maybeSingle();
  return data?.card_id ?? null;
}
async function itemCard(itemId: string) {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("checklist_items").select("checklist_id").eq("id", itemId).maybeSingle();
  return data ? checklistCard(data.checklist_id) : null;
}

// ================================================================ Videos and Shorts (Frame.io links)
export async function addCardLink(cardId: string, kind: "video" | "short", title: string, url: string): Promise<Result> {
  const me = await requireMe();
  if (!isId(cardId) || !["video", "short"].includes(kind)) return { ok: false, error: "Pick Video or Short." };
  const t = title.replace(/\s+/g, " ").trim();
  if (t.length > 120) return { ok: false, error: "Titles can have up to 120 characters." };
  const c = checkFrameio(url);
  if (!c.ok) return { ok: false, error: c.error };
  const supabase = await supabaseServer();
  const { error } = await supabase.from("card_links").insert({ card_id: cardId, kind, title: t, url: c.url, position: Date.now(), created_by: me.id });
  if (error) return { ok: false, error: say(error, "Clients cannot add links.") };
  await refreshCard(cardId, "card.edit", { section: kind === "short" ? "shorts" : "videos" });
  return { ok: true };
}

export async function updateCardLink(linkId: string, kind: "video" | "short", title: string): Promise<Result> {
  await requireMe();
  if (!isId(linkId) || !["video", "short"].includes(kind)) return { ok: false, error: "Pick Video or Short." };
  const t = title.replace(/\s+/g, " ").trim();
  if (t.length > 120) return { ok: false, error: "Titles can have up to 120 characters." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("card_links").update({ kind, title: t }).eq("id", linkId).select("card_id").maybeSingle();
  if (error || !data) return { ok: false, error: "You cannot change this link." };
  await refreshCard(data.card_id);
  return { ok: true };
}

export async function deleteCardLink(linkId: string): Promise<Result> {
  await requireMe();
  if (!isId(linkId)) return { ok: false, error: "Unknown link." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("card_links").delete().eq("id", linkId).select("card_id").maybeSingle();
  if (error || !data) return { ok: false, error: "You cannot remove this link." };
  await refreshCard(data.card_id, "card.edit", { section: "videos" });
  return { ok: true };
}

// ================================================================ Script versions (text in the database)
export async function saveScriptVersion(cardId: string, body: string, source: "paste" | "upload", fileName: string): Promise<Result> {
  const me = await requireMe();
  const text = (typeof body === "string" ? body : "").replace(/\r\n/g, "\n");
  if (!isId(cardId) || !["paste", "upload"].includes(source)) return { ok: false, error: "Unknown card." };
  if (!text.trim()) return { ok: false, error: "The script is empty." };
  if (text.length > 200_000) return { ok: false, error: "The script is too long (200,000 characters at most)." };
  const name = fileName.trim().slice(0, 200);
  if (source === "upload" && !/\.txt$/i.test(name)) return { ok: false, error: "Only .txt files can be added as a script." };
  const supabase = await supabaseServer();
  const { error } = await supabase.from("script_versions").insert({ card_id: cardId, body: text, source, file_name: name, created_by: me.id });
  if (error) return { ok: false, error: say(error, "Clients cannot change the script.") };
  // The newest version is the card's current script (what automations read).
  await supabase.from("cards").update({ script: text }).eq("id", cardId);
  // Keep the current version and the 3 before it.
  const { data: all } = await supabase.from("script_versions").select("id").eq("card_id", cardId).order("created_at", { ascending: false });
  const extra = (all ?? []).slice(KEEP_SCRIPT_VERSIONS).map((v) => v.id);
  if (extra.length) await supabase.from("script_versions").delete().in("id", extra);
  await refreshCard(cardId, "card.edit", { section: "script" });
  return { ok: true };
}

/** Makes an old version the current one again (saved as a new version). */
export async function restoreScriptVersion(versionId: string): Promise<Result> {
  await requireMe();
  if (!isId(versionId)) return { ok: false, error: "Unknown version." };
  const supabase = await supabaseServer();
  const { data } = await supabase.from("script_versions").select("card_id, body, file_name").eq("id", versionId).maybeSingle();
  if (!data) return { ok: false, error: "That version is gone." };
  return saveScriptVersion(data.card_id, data.body, "paste", data.file_name);
}

// ================================================================ checklists
export async function addChecklist(cardId: string, title: string): Promise<Result> {
  await requireMe();
  const t = title.replace(/\s+/g, " ").trim() || "Checklist";
  if (!isId(cardId) || t.length > 120) return { ok: false, error: "Checklist titles have up to 120 characters." };
  const supabase = await supabaseServer();
  const { error } = await supabase.from("checklists").insert({ card_id: cardId, title: t, position: Date.now() });
  if (error) return { ok: false, error: say(error, "Clients cannot add checklists.") };
  await refreshCard(cardId, "card.edit", { section: "checklist" });
  return { ok: true };
}

export async function updateChecklist(checklistId: string, patch: { title?: string; hide_checked?: boolean }): Promise<Result> {
  await requireMe();
  if (!isId(checklistId)) return { ok: false, error: "Unknown checklist." };
  const p: { title?: string; hide_checked?: boolean } = {};
  if (typeof patch.title === "string") {
    const t = patch.title.replace(/\s+/g, " ").trim();
    if (t.length < 1 || t.length > 120) return { ok: false, error: "Checklist titles have 1 to 120 characters." };
    p.title = t;
  }
  if (typeof patch.hide_checked === "boolean") p.hide_checked = patch.hide_checked;
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("checklists").update(p).eq("id", checklistId).select("card_id").maybeSingle();
  if (error || !data) return { ok: false, error: "You cannot change this checklist." };
  await refreshCard(data.card_id);
  return { ok: true };
}

export async function deleteChecklist(checklistId: string): Promise<Result> {
  await requireMe();
  if (!isId(checklistId)) return { ok: false, error: "Unknown checklist." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("checklists").delete().eq("id", checklistId).select("card_id").maybeSingle();
  if (error || !data) return { ok: false, error: "You cannot delete this checklist." };
  await refreshCard(data.card_id, "card.edit", { section: "checklist" });
  return { ok: true };
}

export async function addChecklistItem(checklistId: string, text: string): Promise<Result> {
  await requireMe();
  const t = text.replace(/\s+/g, " ").trim();
  if (!isId(checklistId) || t.length < 1 || t.length > 500) return { ok: false, error: "Items have 1 to 500 characters." };
  const supabase = await supabaseServer();
  const { data: last } = await supabase.from("checklist_items").select("position").eq("checklist_id", checklistId)
    .order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("checklist_items").insert({ checklist_id: checklistId, text: t, position: (last?.position ?? 0) + 1024 });
  if (error) return { ok: false, error: say(error, "Clients cannot add items.") };
  const cardId = await checklistCard(checklistId);
  if (cardId) await refreshCard(cardId);
  return { ok: true };
}

type ItemPatch = { text?: string; done?: boolean; position?: number; due_at?: string | null; assignee_id?: string | null };
export async function updateChecklistItem(itemId: string, patch: ItemPatch): Promise<Result> {
  await requireMe();
  if (!isId(itemId)) return { ok: false, error: "Unknown item." };
  const p: ItemPatch = {};
  if (typeof patch.text === "string") {
    const t = patch.text.replace(/\s+/g, " ").trim();
    if (t.length < 1 || t.length > 500) return { ok: false, error: "Items have 1 to 500 characters." };
    p.text = t;
  }
  if (typeof patch.done === "boolean") p.done = patch.done;
  if (typeof patch.position === "number" && Number.isFinite(patch.position)) p.position = patch.position;
  if (patch.due_at !== undefined) {
    if (patch.due_at !== null && Number.isNaN(new Date(patch.due_at).getTime())) return { ok: false, error: "That date is not valid." };
    p.due_at = patch.due_at;
  }
  if (patch.assignee_id !== undefined) {
    if (patch.assignee_id !== null && !isId(patch.assignee_id)) return { ok: false, error: "Unknown person." };
    p.assignee_id = patch.assignee_id;
  }
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("checklist_items").update(p).eq("id", itemId).select("checklist_id").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "Only people on this board can be assigned, and clients cannot change items.") };
  const cardId = await checklistCard(data.checklist_id);
  if (cardId) await refreshCard(cardId);
  return { ok: true };
}

export type DeletedItem = { checklist_id: string; text: string; done: boolean; position: number; due_at: string | null; assignee_id: string | null };

/** Deletes an item and returns it, so the screen can offer Undo. */
export async function deleteChecklistItem(itemId: string): Promise<{ ok: true; item: DeletedItem } | { ok: false; error: string }> {
  await requireMe();
  if (!isId(itemId)) return { ok: false, error: "Unknown item." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("checklist_items").delete().eq("id", itemId)
    .select("checklist_id, text, done, position, due_at, assignee_id").maybeSingle();
  if (error || !data) return { ok: false, error: "You cannot delete this item." };
  const cardId = await checklistCard(data.checklist_id);
  if (cardId) await refreshCard(cardId);
  return { ok: true, item: data };
}

export async function restoreChecklistItem(item: DeletedItem): Promise<Result> {
  await requireMe();
  if (!isId(item.checklist_id)) return { ok: false, error: "Unknown checklist." };
  const supabase = await supabaseServer();
  const { error } = await supabase.from("checklist_items").insert({
    checklist_id: item.checklist_id, text: String(item.text).slice(0, 500), done: Boolean(item.done),
    position: Number(item.position) || 0, due_at: item.due_at, assignee_id: item.assignee_id,
  });
  if (error) return { ok: false, error: "Could not bring the item back." };
  const cardId = await checklistCard(item.checklist_id);
  if (cardId) await refreshCard(cardId);
  return { ok: true };
}

/**
 * Convert to card: a new card right below this card in the same list, titled
 * with the item text, with the item's due date and assignee. The item is
 * removed; the screen offers Undo (archives the new card, brings the item back).
 */
export async function convertItemToCard(itemId: string): Promise<{ ok: true; cardId: string; code: string; number: number; item: DeletedItem } | { ok: false; error: string }> {
  await requireMe();
  if (!isId(itemId)) return { ok: false, error: "Unknown item." };
  const supabase = await supabaseServer();
  const { data: item } = await supabase.from("checklist_items").select("checklist_id, text, done, position, due_at, assignee_id").eq("id", itemId).maybeSingle();
  if (!item) return { ok: false, error: "That item is gone." };
  const cardId = await checklistCard(item.checklist_id);
  const src = cardId ? await boardOfCard(cardId) : null;
  if (!src) return { ok: false, error: "That card is gone." };
  const { data: list } = await supabase.from("lists").select("kind").eq("id", src.listId).maybeSingle();
  // New cards start in a normal list; from Ready or Done the new card goes to the board's first normal list.
  let targetList = src.listId;
  if (list?.kind !== "normal") {
    const { data: first } = await supabase.from("lists").select("id").eq("board_id", src.boardId).eq("kind", "normal").is("archived_at", null)
      .order("position").limit(1).maybeSingle();
    if (!first) return { ok: false, error: "This board has no normal list for the new card." };
    targetList = first.id;
  }
  const title = item.text.replace(/[<>]/g, "").slice(0, 100).trim() || "Untitled";
  const { data: card, error } = await supabase.rpc("create_card", { p_list: targetList, p_title: title });
  if (error || !card) return { ok: false, error: say(error, "Could not create the card.") };
  // Place it right below the original card when both are in the same list.
  if (targetList === src.listId) {
    const { data: next } = await supabase.from("cards").select("position").eq("list_id", src.listId).is("archived_at", null)
      .gt("position", src.position).neq("id", card.id).order("position").limit(1).maybeSingle();
    const pos = next ? (src.position + next.position) / 2 : src.position + 1024;
    await supabase.rpc("move_card", { p_card: card.id, p_list: src.listId, p_position: pos });
  }
  if (item.due_at) await supabase.from("cards").update({ due_at: item.due_at }).eq("id", card.id);
  if (item.assignee_id) await supabase.from("card_members").insert({ card_id: card.id, user_id: item.assignee_id });
  await supabase.from("checklist_items").delete().eq("id", itemId);
  await log(src.boardId, card.id, "card.create", { list: "checklist item" });
  revalidatePath(`/b/${src.code}`);
  return { ok: true, cardId: card.id, code: src.code, number: card.number, item };
}

// ================================================================ card: complete, template, join
export async function setCardComplete(cardId: string, complete: boolean): Promise<Result> {
  await requireMe();
  if (!isId(cardId)) return { ok: false, error: "Unknown card." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("cards").update({ completed_at: complete ? new Date().toISOString() : null }).eq("id", cardId).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "You cannot change this card.") };
  await refreshCard(cardId, complete ? "card.complete" : "card.reopen");
  return { ok: true };
}

export async function setCardTemplate(cardId: string, isTemplate: boolean): Promise<Result> {
  await requireMe();
  if (!isId(cardId)) return { ok: false, error: "Unknown card." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("cards").update({ is_template: isTemplate }).eq("id", cardId).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "You cannot change this card.") };
  await refreshCard(cardId, isTemplate ? "card.template" : "card.untemplate");
  return { ok: true };
}

export async function joinCard(cardId: string, join: boolean): Promise<Result> {
  const me = await requireMe();
  if (!isId(cardId)) return { ok: false, error: "Unknown card." };
  const supabase = await supabaseServer();
  const { error } = join
    ? await supabase.from("card_members").upsert({ card_id: cardId, user_id: me.id }, { onConflict: "card_id,user_id" })
    : await supabase.from("card_members").delete().eq("card_id", cardId).eq("user_id", me.id);
  if (error) return { ok: false, error: "Only editors on this board can join cards." };
  await refreshCard(cardId, "card.members");
  return { ok: true };
}

// ================================================================ lists
export async function setListColor(listId: string, color: string | null): Promise<Result> {
  await requireMe();
  if (!isId(listId) || (color !== null && !LIST_COLORS.includes(color))) return { ok: false, error: "Pick a colour." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("lists").update({ color }).eq("id", listId).select("board_id").maybeSingle();
  if (error || !data) return { ok: false, error: "Only managers can change list colours." };
  const b = await boardOfList(listId);
  if (b) revalidatePath(`/b/${b.code}`);
  return { ok: true };
}

export async function setListPinned(listId: string, pinned: boolean): Promise<Result> {
  await requireMe();
  if (!isId(listId)) return { ok: false, error: "Unknown list." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("lists").update({ pinned }).eq("id", listId).select("board_id").maybeSingle();
  if (error || !data) return { ok: false, error: "Only managers can pin lists." };
  const b = await boardOfList(listId);
  if (b) revalidatePath(`/b/${b.code}`);
  return { ok: true };
}

/** One-time sort of a list's cards: by name (A to Z), due date (soonest first) or date created (newest first). */
export async function sortList(listId: string, by: "name" | "due" | "created"): Promise<Result> {
  await requireMe();
  if (!isId(listId) || !["name", "due", "created"].includes(by)) return { ok: false, error: "Pick how to sort." };
  const supabase = await supabaseServer();
  const { data: cards } = await supabase.from("cards").select("id, title_a, due_at, created_at").eq("list_id", listId).is("archived_at", null);
  const list = [...(cards ?? [])];
  if (by === "name") list.sort((a, b) => (a.title_a ?? "").localeCompare(b.title_a ?? ""));
  else if (by === "due") list.sort((a, b) => (a.due_at ?? "9999").localeCompare(b.due_at ?? "9999"));
  else list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  for (let i = 0; i < list.length; i++) {
    const { error } = await supabase.from("cards").update({ position: (i + 1) * 1024 }).eq("id", list[i].id);
    if (error) return { ok: false, error: say(error, "Clients cannot sort lists.") };
  }
  const b = await boardOfList(listId);
  if (b) { await log(b.boardId, null, "list.sort", { list: b.name, by }); revalidatePath(`/b/${b.code}`); }
  return { ok: true };
}

/**
 * Copy list: a new normal list right after this one with copies of its cards
 * (titles, description, script, due date, labels and checklists; never files,
 * links, members, publish state or expiry).
 */
export async function copyList(listId: string, name: string): Promise<Result> {
  await requireMe();
  const n = name.replace(/\s+/g, " ").trim();
  if (!isId(listId) || n.length < 1 || n.length > 60) return { ok: false, error: "The new list needs a name (up to 60 characters)." };
  const supabase = await supabaseServer();
  const { data: src } = await supabase.from("lists").select("board_id, position, color").eq("id", listId).maybeSingle();
  if (!src) return { ok: false, error: "That list is gone." };
  const { data: after } = await supabase.from("lists").select("position").eq("board_id", src.board_id).is("archived_at", null)
    .gt("position", src.position).order("position").limit(1).maybeSingle();
  const pos = after ? (src.position + after.position) / 2 : src.position + 1024;
  const { data: nl, error } = await supabase.from("lists").insert({ board_id: src.board_id, name: n, position: pos, color: src.color }).select("id").single();
  if (error || !nl) return { ok: false, error: "Only managers can copy lists." };
  const { data: cards } = await supabase.from("cards").select("id, title_a").eq("list_id", listId).is("archived_at", null).order("position");
  for (const c of cards ?? []) {
    const { data: copy } = await supabase.rpc("copy_card", { p_card: c.id, p_list: nl.id, p_title: c.title_a ?? "" });
    if (copy) await copyChecklists(c.id, copy.id);
  }
  const b = await boardOfList(listId);
  if (b) { await log(b.boardId, null, "list.create", { list: n }); revalidatePath(`/b/${b.code}`); }
  return { ok: true };
}

/** Checklists travel with a copied card (text only). */
export async function copyChecklists(fromCardId: string, toCardId: string): Promise<void> {
  await requireMe();
  if (!isId(fromCardId) || !isId(toCardId)) return;
  const supabase = await supabaseServer();
  const { data: lists } = await supabase.from("checklists").select("id, title, position, hide_checked").eq("card_id", fromCardId).order("position");
  for (const cl of lists ?? []) {
    const { data: ncl } = await supabase.from("checklists").insert({ card_id: toCardId, title: cl.title, position: cl.position, hide_checked: cl.hide_checked }).select("id").single();
    if (!ncl) continue;
    const { data: items } = await supabase.from("checklist_items").select("text, done, position, due_at").eq("checklist_id", cl.id).order("position");
    if (items?.length) await supabase.from("checklist_items").insert(items.map((it) => ({ checklist_id: ncl.id, text: it.text, done: it.done, position: it.position, due_at: it.due_at })));
  }
}

/**
 * Move list: to another position on this board, or to another board (the
 * cards move with it and get that board's card numbers; labels and members
 * that do not belong there are dropped, as with moving a single card).
 */
export async function moveListTo(listId: string, boardId: string, index: number): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  await requireMe();
  if (!isId(listId) || !isId(boardId) || !Number.isInteger(index) || index < 0) return { ok: false, error: "Pick a board and a position." };
  const supabase = await supabaseServer();
  const { data: src } = await supabase.from("lists").select("board_id, name, kind, color").eq("id", listId).maybeSingle();
  if (!src) return { ok: false, error: "That list is gone." };
  const { data: others } = await supabase.from("lists").select("id, position").eq("board_id", boardId).is("archived_at", null).neq("id", listId).order("position");
  const before = others?.[index - 1]?.position;
  const after = others?.[index]?.position;
  const pos = before === undefined && after === undefined ? 1024 : before === undefined ? after! / 2 : after === undefined ? before + 1024 : (before + after) / 2;

  if (boardId === src.board_id) {
    const { error } = await supabase.from("lists").update({ position: pos }).eq("id", listId);
    if (error) return { ok: false, error: "Only managers can move lists." };
    const b = await boardOfList(listId);
    if (b) revalidatePath(`/b/${b.code}`);
    return { ok: true, code: b?.code ?? "" };
  }

  // Another board: new list there, move every card across, remove the empty old list.
  const { data: nl, error } = await supabase.from("lists").insert({ board_id: boardId, name: src.name, position: pos, color: src.color }).select("id").single();
  if (error || !nl) return { ok: false, error: "You need to be a manager on both boards to move a list." };
  const { data: cards } = await supabase.from("cards").select("id, position").eq("list_id", listId).is("archived_at", null).order("position");
  for (const c of cards ?? []) {
    const { error: mErr } = await supabase.rpc("move_card_to_board", { p_card: c.id, p_list: nl.id, p_position: c.position });
    if (mErr) return { ok: false, error: say(mErr, "Some cards could not be moved; the list was copied partly. Check both boards.") };
  }
  const { count } = await supabase.from("cards").select("id", { count: "exact", head: true }).eq("list_id", listId);
  if ((count ?? 0) === 0) await supabase.from("lists").delete().eq("id", listId);
  else await supabase.from("lists").update({ archived_at: new Date().toISOString(), kind: "normal" }).eq("id", listId);
  const oldBoard = await supabase.from("boards").select("code").eq("id", src.board_id).maybeSingle();
  const newBoard = await supabase.from("boards").select("code").eq("id", boardId).maybeSingle();
  if (oldBoard.data) revalidatePath(`/b/${oldBoard.data.code}`);
  if (newBoard.data) revalidatePath(`/b/${newBoard.data.code}`);
  return { ok: true, code: newBoard.data?.code ?? "" };
}
