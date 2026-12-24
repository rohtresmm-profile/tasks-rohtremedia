"use server";

// Phase 4.5B: board menu actions. They run as the signed-in person, so the
// database rules decide (managers and admins change the board; editors may
// manage labels; copying a board and templates are admin-only because only
// admins create boards).
import { revalidatePath } from "next/cache";
import { powerupName } from "@/lib/powerups";
import { audit } from "@/lib/admin-tools";
import { requireAdmin, requireMe } from "@/lib/auth";
import { activityParts, type Part } from "@/lib/activity";
import { fmtAgo } from "@/lib/format";
import type { FieldType } from "@/lib/custom-fields";
import { seedFields } from "@/lib/custom-fields-seed";
import { isLabelColor, type BoardLabel, type LabelColor } from "@/lib/labels";
import { drainStorageQueue, removeStoredFiles } from "@/lib/file-store";
import { listExpiresAt } from "@/lib/expiry";
import { supabaseServer } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

async function pathOf(boardId: string) {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("boards").select("code").eq("id", boardId).maybeSingle();
  return data ? `/b/${data.code}` : null;
}
async function refresh(boardId: string) {
  const p = await pathOf(boardId);
  if (p) revalidatePath(p);
  revalidatePath("/boards");
}
async function log(boardId: string, action: string, data: Record<string, string> = {}, cardId: string | null = null) {
  const me = await requireMe();
  const supabase = await supabaseServer();
  await supabase.from("activity").insert({ board_id: boardId, card_id: cardId, actor_id: me.id, action, data });
}

// ---------------------------------------------------------------- about
export async function saveAbout(boardId: string, name: string, description: string): Promise<Result> {
  await requireMe();
  const n = name.replace(/\s+/g, " ").trim();
  const d = description.replace(/\r\n/g, "\n").trim();
  if (!isId(boardId)) return { ok: false, error: "Unknown board." };
  if (n.length < 1 || n.length > 80) return { ok: false, error: "The board name needs 1 to 80 characters." };
  if (d.length > 2000) return { ok: false, error: "The description can have up to 2,000 characters." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("boards").update({ name: n, description: d }).eq("id", boardId).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "Only managers can change the board details." };
  await log(boardId, "board.about");
  await refresh(boardId);
  return { ok: true };
}

// ---------------------------------------------------------------- labels
export async function createLabel(boardId: string, name: string, color: LabelColor): Promise<{ ok: true; label: BoardLabel } | { ok: false; error: string }> {
  await requireMe();
  const n = name.replace(/\s+/g, " ").trim();
  if (!isId(boardId) || !isLabelColor(color)) return { ok: false, error: "Pick a colour." };
  if (n.length > 40) return { ok: false, error: "Label names can have up to 40 characters." };
  const supabase = await supabaseServer();
  const { count } = await supabase.from("board_labels").select("id", { count: "exact", head: true }).eq("board_id", boardId);
  const { data, error } = await supabase
    .from("board_labels").insert({ board_id: boardId, name: n, color, position: count ?? 0 }).select("id, name, color").single();
  if (error || !data) return { ok: false, error: "Clients cannot create labels." };
  await refresh(boardId);
  return { ok: true, label: { id: data.id, name: data.name, color: data.color as LabelColor } };
}

export async function updateLabel(labelId: string, name: string, color: LabelColor): Promise<Result> {
  await requireMe();
  const n = name.replace(/\s+/g, " ").trim();
  if (!isId(labelId) || !isLabelColor(color)) return { ok: false, error: "Pick a colour." };
  if (n.length > 40) return { ok: false, error: "Label names can have up to 40 characters." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("board_labels").update({ name: n, color }).eq("id", labelId).select("board_id").maybeSingle();
  if (error || !data) return { ok: false, error: "You cannot change this label." };
  await refresh(data.board_id);
  return { ok: true };
}

export async function deleteLabel(labelId: string): Promise<Result> {
  await requireMe();
  if (!isId(labelId)) return { ok: false, error: "Unknown label." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("board_labels").delete().eq("id", labelId).select("board_id").maybeSingle();
  if (error || !data) return { ok: false, error: "You cannot delete this label." };
  await refresh(data.board_id);
  return { ok: true };
}

// ---------------------------------------------------------------- activity
const WORDS: Record<string, (d: Record<string, unknown>) => string> = {
  "card.create": (d) => `added a card${d.list ? ` to ${d.list}` : ""}`,
  "card.move": (d) => `moved a card from ${d.from} to ${d.to}`,
  "card.automation": (d) => (d.do === "copy" ? `a board rule copied a card to ${d.to}` : d.do === "move" ? `a board rule moved a card to ${d.to}` : "a board rule changed a card"),
  "automation.create": () => "added an automation rule",
  "automation.edit": () => "changed an automation rule",
  "automation.delete": () => "deleted an automation rule",
  "card.move_board": (d) => `moved a card here from ${d.from_board}`,
  "card.copy": (d) => `copied a card from ${d.from_board}-${String(d.from_number ?? "").padStart(3, "0")}`,
  "card.rename": () => "renamed a card",
  "card.repeat": (d) => `the Card repeater made a copy of card ${String(d.from_number ?? "").padStart(3, "0")}`,
  "card.repeat_set": (d) => `made a card repeat every ${d.every ?? "week"}`,
  "card.repeat_off": () => "stopped a card from repeating",
  "card.voiceover": (d) => `made a voice-over${d.voice ? ` with the voice ${d.voice}` : ""}`,
  "board.powerup": (d) => `switched ${d.on ? "on" : "off"} the ${powerupName(String(d.kind ?? ""))} Power-Up`,
  "card.edit": (d) => `edited the ${d.section ?? "card"} of a card`,
  "card.archive": () => "archived a card",
  "card.restore": () => "restored a card",
  "card.delete": (d) => `deleted the card ${d.code ?? ""}`,
  "card.expired": (d) => `${d.code ?? "A card"} was deleted by the 15-day rule`,
  "list.expired": (d) => `the archived list ${d.list ?? ""} was deleted by the 15-day rule`,
  "card.keep": () => "kept a card 15 more days",
  "card.labels": () => "changed the labels of a card",
  "card.members": () => "changed the members of a card",
  "card.due": (d) => (d.due ? "set a due date" : "removed a due date"),
  "card.cover": () => "changed a card cover",
  "list.create": (d) => `added the list ${d.list}`,
  "list.kind": (d) => `made ${d.list} the ${d.kind === "normal" ? "normal" : d.kind} list`,
  "list.archive": (d) => `archived the list ${d.list}`,
  "list.restore": (d) => `restored the list ${d.list}`,
  "list.delete": (d) => `deleted the list ${d.list} and its cards`,
  "list.defaults": () => "added the usual lists",
  "board.background": () => "changed the background",
  "board.about": () => "edited the board details",
  "board.member_set": (d) => `changed a member's role${d.role ? ` to ${d.role}` : ""}`,
  "board.member_remove": () => "removed a member",
  "board.join_link": () => "joined with the invite link",
  "board.link_create": () => "created the invite link",
  "board.link_delete": () => "deleted the invite link",
  "board.close": () => "closed the board",
  "board.reopen": () => "reopened the board",
};

export type BoardActivity = { id: number; who: string; text: string; when: string; at: string; cardNumber: number | null; parts: Part[] | null };

/** The board log, newest first; with actorId, only what that person did (the profile card on the board avatars). */
export async function loadActivity(boardId: string, actorId?: string): Promise<BoardActivity[]> {
  await requireMe();
  if (!isId(boardId)) return [];
  const supabase = await supabaseServer();
  if (actorId !== undefined && !isId(actorId)) return [];
  let query = supabase.from("activity").select("id, action, data, at, actor_id, card_id").eq("board_id", boardId);
  if (actorId) query = query.eq("actor_id", actorId);
  const { data: rows } = await query.order("at", { ascending: false }).limit(60);
  const actorIds = [...new Set((rows ?? []).map((r) => r.actor_id).filter((x): x is string => Boolean(x)))];
  const cardIds = [...new Set((rows ?? []).map((r) => r.card_id).filter((x): x is string => Boolean(x)))];
  const [{ data: people }, { data: cards }] = await Promise.all([
    actorIds.length ? supabase.from("profiles").select("id, name, email").in("id", actorIds) : Promise.resolve({ data: [] as { id: string; name: string; email: string }[] }),
    cardIds.length ? supabase.from("cards").select("id, number").in("id", cardIds) : Promise.resolve({ data: [] as { id: string; number: number }[] }),
  ]);
  const who = new Map((people ?? []).map((p) => [p.id, p.name || p.email]));
  const num = new Map((cards ?? []).map((c) => [c.id, c.number]));
  const { data: board } = await supabase.from("boards").select("code").eq("id", boardId).maybeSingle();
  const code = board?.code ?? "";
  return (rows ?? []).map((r) => {
    const n = r.card_id ? num.get(r.card_id) ?? null : null;
    // Phase 4.7C: card entries use the shared wording (src/lib/activity.ts), naming the card as a link.
    const cardPart: Part = n !== null ? { text: `${code}-${String(n).padStart(3, "0")}`, href: `/b/${code}?card=${n}` } : "a card";
    const isCard = r.action.startsWith("card.") || r.action.startsWith("check.") || r.action.startsWith("file.");
    return {
      id: r.id,
      who: r.actor_id ? who.get(r.actor_id) || "A former member" : "Rohtrello",
      text: (WORDS[r.action] ?? (() => r.action))((r.data ?? {}) as Record<string, unknown>),
      when: fmtAgo(r.at),
      at: r.at,
      cardNumber: n,
      parts: isCard && r.action !== "card.delete" && r.action !== "card.expired" ? activityParts(r.action, r.data, cardPart, code) : null,
    };
  });
}

// ---------------------------------------------------------------- archived items
export type ArchivedItems = {
  cards: { id: string; number: number; title: string; when: string; expiresAt: string | null }[];
  lists: { id: string; name: string; when: string; expiresAt: string }[];
};

export async function loadArchived(boardId: string): Promise<ArchivedItems> {
  await requireMe();
  if (!isId(boardId)) return { cards: [], lists: [] };
  const supabase = await supabaseServer();
  const [{ data: cards }, { data: lists }] = await Promise.all([
    supabase.from("cards").select("id, number, title_a, archived_at, expires_at").eq("board_id", boardId).not("archived_at", "is", null).order("archived_at", { ascending: false }).limit(200),
    supabase.from("lists").select("id, name, archived_at").eq("board_id", boardId).not("archived_at", "is", null).order("archived_at", { ascending: false }),
  ]);
  return {
    cards: (cards ?? []).map((c) => ({ id: c.id, number: c.number, title: c.title_a ?? "Untitled", when: fmtAgo(c.archived_at), expiresAt: c.expires_at })),
    lists: (lists ?? []).map((l) => ({ id: l.id, name: l.name, when: fmtAgo(l.archived_at), expiresAt: listExpiresAt(l.archived_at!) })),
  };
}

export async function restoreList(listId: string): Promise<Result> {
  await requireMe();
  if (!isId(listId)) return { ok: false, error: "Unknown list." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("lists").update({ archived_at: null }).eq("id", listId).select("board_id, name").maybeSingle();
  if (error || !data) return { ok: false, error: "Only managers can restore lists." };
  await log(data.board_id, "list.restore", { list: data.name });
  await refresh(data.board_id);
  return { ok: true };
}

/**
 * Deletes an archived list for good, with every card still in it (and all
 * their rows). Stored files of those cards are queued for removal from R2 by
 * the database (attachments_queue_delete). Managers and admins only: the
 * database rules on cards and lists decide. Archive the list first.
 */
export async function deleteListForever(listId: string): Promise<Result> {
  await requireMe();
  if (!isId(listId)) return { ok: false, error: "Unknown list." };
  const supabase = await supabaseServer();
  const { data: list } = await supabase.from("lists").select("board_id, name, archived_at").eq("id", listId).maybeSingle();
  if (!list) return { ok: false, error: "That list no longer exists." };
  if (!list.archived_at) return { ok: false, error: "Archive the list first; only archived lists can be deleted." };
  const { data: files } = await supabase.from("attachments").select("storage_key, cards!inner(list_id)").eq("cards.list_id", listId);
  const { error: cardsErr } = await supabase.from("cards").delete().eq("list_id", listId);
  if (cardsErr) return { ok: false, error: "Only managers and admins can delete lists." };
  const { data, error } = await supabase.from("lists").delete().eq("id", listId).select("id");
  if (error || !data?.length) return { ok: false, error: "Only managers and admins can delete lists." };
  await removeStoredFiles((files ?? []).map((f) => f.storage_key));
  await log(list.board_id, "list.delete", { list: list.name });
  await refresh(list.board_id);
  revalidatePath("/archived");
  return { ok: true };
}

/**
 * Deletes a card for good, with everything on it. The database removes the
 * card's rows with it (titles, description, script versions, links and
 * reference videos, checklists and items, labels and members on the card,
 * custom field values, comments, activity, file records); the stored files
 * themselves are removed from R2 by removeStoredFiles. Managers and admins
 * only (the database rule decides). One line stays in the board log:
 * "deleted the card ABC-012" (the code only).
 */
async function deleteCardAndFiles(cardId: string, mustBeArchived: boolean): Promise<Result> {
  await requireMe();
  if (!isId(cardId)) return { ok: false, error: "Unknown card." };
  const supabase = await supabaseServer();
  const { data: card } = await supabase.from("cards").select("board_id, number, archived_at, boards(code)").eq("id", cardId).maybeSingle();
  if (!card) return { ok: false, error: "That card no longer exists." };
  if (mustBeArchived && !card.archived_at) return { ok: false, error: "Archive the card first; only archived cards can be deleted." };
  // Collect the stored files first: their rows go with the card.
  const { data: files } = await supabase.from("attachments").select("storage_key").eq("card_id", cardId);
  const { data, error } = await supabase.from("cards").delete().eq("id", cardId).select("id");
  if (error || !data?.length) return { ok: false, error: "Only managers and admins can delete cards." };
  await removeStoredFiles((files ?? []).map((f) => f.storage_key));
  const code = (card.boards as { code: string } | null)?.code ?? "";
  await log(card.board_id, "card.delete", { code: `${code}-${String(card.number).padStart(3, "0")}` });
  await refresh(card.board_id);
  return { ok: true };
}

/** Keep a card 15 more days before the 15-day rule deletes it (managers; at most twice). */
export async function keepCard(cardId: string): Promise<{ ok: true; until: string } | { ok: false; error: string }> {
  await requireMe();
  if (!isId(cardId)) return { ok: false, error: "Unknown card." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("keep_card", { p_card: cardId });
  if (error || !data) return { ok: false, error: error && ["42501", "22023"].includes(error.code ?? "") ? error.message : "Could not keep the card." };
  const { data: card } = await supabase.from("cards").select("board_id").eq("id", cardId).maybeSingle();
  if (card) await refresh(card.board_id);
  return { ok: true, until: data };
}

/** Archived items view: deletes an archived card for good. */
export async function deleteCardForever(cardId: string): Promise<Result> {
  return deleteCardAndFiles(cardId, true);
}

/** Quick edit on the board: deletes any card for good (after a confirmation on screen). */
export async function deleteCardNow(cardId: string): Promise<Result> {
  return deleteCardAndFiles(cardId, false);
}

// ---------------------------------------------------------------- delete a board for good (admins)
/** Deletes the board and everything on it (cards, lists, labels, fields, members, activity; files are queued for R2). */
export async function deleteBoard(boardId: string, typedCode: string): Promise<Result> {
  const me = await requireAdmin();
  if (!isId(boardId)) return { ok: false, error: "Unknown board." };
  const supabase = await supabaseServer();
  const { data: board } = await supabase.from("boards").select("code, name").eq("id", boardId).maybeSingle();
  const { error } = await supabase.rpc("delete_board", { p_board: boardId, p_code: typedCode });
  if (error) return { ok: false, error: ["42501", "22023", "P0002"].includes(error.code ?? "") ? error.message : "Could not delete the board." };
  // the board's files were queued by delete_board; remove them from Cloudflare now, not at the nightly clean-up
  await drainStorageQueue(2000);
  if (board) await audit(me, "board.delete", `${board.code} · ${board.name}`);
  revalidatePath("/boards");
  revalidatePath("/archived");
  revalidatePath("/admin", "layout");
  return { ok: true };
}

// ---------------------------------------------------------------- close / reopen
export async function setBoardClosed(boardId: string, closed: boolean): Promise<Result> {
  await requireMe();
  if (!isId(boardId)) return { ok: false, error: "Unknown board." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from("boards").update({ archived_at: closed ? new Date().toISOString() : null }).eq("id", boardId).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "Only managers can close or reopen the board." };
  await log(boardId, closed ? "board.close" : "board.reopen");
  await refresh(boardId);
  revalidatePath("/admin", "layout");
  return { ok: true };
}

// ---------------------------------------------------------------- copy board, templates (admins)
/**
 * Copies a board: lists (and their Ready/Done flags), labels, and optionally
 * the cards of normal lists (titles, description, script, due date, labels).
 * Never copies files, links, members, publish state or expiry dates.
 */
export async function copyBoard(boardId: string, name: string, code: string, withCards: boolean): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  const me = await requireAdmin();
  const n = name.replace(/\s+/g, " ").trim();
  const c = code.trim().toUpperCase();
  if (!isId(boardId)) return { ok: false, error: "Unknown board." };
  if (n.length < 1 || n.length > 80) return { ok: false, error: "The new board needs a name." };
  if (!/^[A-Z][A-Z0-9]{1,5}$/.test(c)) return { ok: false, error: "Code: 2 to 6 letters or digits, starting with a letter." };
  const supabase = await supabaseServer();
  const { data: src } = await supabase.from("boards").select("name, code, client_name, background, description, workspace_id").eq("id", boardId).maybeSingle();
  if (!src) return { ok: false, error: "That board no longer exists." };

  const { data: nb, error } = await supabase
    .from("boards")
    .insert({ name: n, code: c, client_name: src.client_name, background: src.background, description: src.description, created_by: me.id, workspace_id: src.workspace_id }) // the copy stays in the same workspace
    .select("id").single();
  if (error || !nb) return { ok: false, error: error?.code === "23505" ? `The code ${c} is already used.` : "Could not copy the board." };

  const [{ data: lists }, { data: labels }] = await Promise.all([
    supabase.from("lists").select("id, name, kind, position").eq("board_id", boardId).is("archived_at", null).order("position"),
    supabase.from("board_labels").select("id, name, color, position").eq("board_id", boardId).order("position"),
  ]);
  const listMap = new Map<string, string>();
  for (const l of lists ?? []) {
    const { data: nl } = await supabase.from("lists").insert({ board_id: nb.id, name: l.name, kind: l.kind, position: l.position }).select("id").single();
    if (nl) listMap.set(l.id, nl.id);
  }
  const labelMap = new Map<string, string>();
  for (const lb of labels ?? []) {
    const { data: nlb } = await supabase.from("board_labels").insert({ board_id: nb.id, name: lb.name, color: lb.color, position: lb.position }).select("id").single();
    if (nlb) labelMap.set(lb.id, nlb.id);
  }
  // Phase 4.7B: custom field definitions and dropdown options (never values).
  const { data: srcFields } = await supabase.from("custom_fields").select("name, type, show_on_front, position, custom_field_options(name, color, position)")
    .eq("board_id", boardId).order("position");
  if (srcFields?.length) {
    await seedFields(supabase, nb.id, srcFields.map((f) => ({
      name: f.name, type: f.type as FieldType, showOnFront: f.show_on_front,
      options: [...(f.custom_field_options ?? [])].sort((a, b) => a.position - b.position).map((o) => ({ name: o.name, color: o.color as LabelColor })),
    })));
  }

  let copied = 0;
  if (withCards) {
    const normal = new Set((lists ?? []).filter((l) => l.kind === "normal").map((l) => l.id));
    const { data: cards } = await supabase
      .from("cards")
      .select("id, list_id, position, title_a, title_b, title_c, title_chosen, description, script, due_at")
      .eq("board_id", boardId).is("archived_at", null).order("position");
    for (const card of (cards ?? []).filter((x) => normal.has(x.list_id))) {
      const { data: nc } = await supabase.rpc("copy_card", { p_card: card.id, p_list: listMap.get(card.list_id)!, p_title: card.title_a ?? "" });
      if (nc) {
        copied++;
        const { data: cls } = await supabase.from("card_labels").select("label_id").eq("card_id", card.id);
        const rows = (cls ?? []).map((x) => labelMap.get(x.label_id)).filter((x): x is string => Boolean(x)).map((label_id) => ({ card_id: nc.id, label_id }));
        if (rows.length) await supabase.from("card_labels").insert(rows);
      }
    }
  }
  await audit(me, "board.create", `${c} · ${n}`, { copied_from: src.code, cards: copied });
  revalidatePath("/boards");
  return { ok: true, code: c };
}

/** Marks a board as a template: it then appears under "Start with" when creating a board. */
export async function setTemplate(boardId: string, isTemplate: boolean): Promise<Result> {
  await requireAdmin();
  if (!isId(boardId)) return { ok: false, error: "Unknown board." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("boards").update({ is_template: isTemplate }).eq("id", boardId).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "Could not change the template setting." };
  await refresh(boardId);
  return { ok: true };
}
