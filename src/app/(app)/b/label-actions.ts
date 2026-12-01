"use server";

// Phase 4.7A: label actions beyond the 4.5B create / update / delete
// (menu-actions.ts). They run as the signed-in person, so the database rules
// decide: managers and editors manage the board's labels, clients read only,
// each person changes only their own colourblind setting.
import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import { isLabelColor, type BoardLabel, type LabelColor } from "@/lib/labels";
import { supabaseServer } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();

async function refresh(boardId: string) {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("boards").select("code").eq("id", boardId).maybeSingle();
  if (data) revalidatePath(`/b/${data.code}`);
  revalidatePath("/planner");
}

/** Create or edit a label. A label needs a title, a colour, or both. */
export async function saveLabel(input: { boardId: string; labelId?: string; name: string; color: LabelColor }): Promise<{ ok: true; label: BoardLabel } | { ok: false; error: string }> {
  await requireMe();
  const name = clean(input.name);
  if (!isId(input.boardId) || (input.labelId && !isId(input.labelId))) return { ok: false, error: "Unknown label." };
  if (!isLabelColor(input.color)) return { ok: false, error: "Pick a colour." };
  if (name.length > 40) return { ok: false, error: "Label titles can have up to 40 characters." };
  if (!name && input.color === "none") return { ok: false, error: "Give the label a title or a colour." };
  const supabase = await supabaseServer();
  if (input.labelId) {
    const { data, error } = await supabase.from("board_labels").update({ name, color: input.color })
      .eq("id", input.labelId).eq("board_id", input.boardId).select("id, name, color").maybeSingle();
    if (error || !data) return { ok: false, error: "Only managers and editors can change labels." };
    await refresh(input.boardId);
    return { ok: true, label: { id: data.id, name: data.name, color: data.color as LabelColor } };
  }
  const { data: last } = await supabase.from("board_labels").select("position").eq("board_id", input.boardId)
    .order("position", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase.from("board_labels")
    .insert({ board_id: input.boardId, name, color: input.color, position: (last?.position ?? -1) + 1 })
    .select("id, name, color").single();
  if (error || !data) return { ok: false, error: "Only managers and editors can create labels." };
  await refresh(input.boardId);
  return { ok: true, label: { id: data.id, name: data.name, color: data.color as LabelColor } };
}

/** How many cards carry this label (shown before deleting it). */
export async function labelUsage(labelId: string): Promise<number> {
  await requireMe();
  if (!isId(labelId)) return 0;
  const supabase = await supabaseServer();
  const { count } = await supabase.from("card_labels").select("card_id", { count: "exact", head: true }).eq("label_id", labelId);
  return count ?? 0;
}

export type DeletedLabel = { id: string; boardId: string; name: string; color: LabelColor; position: number; cardIds: string[] };

/**
 * Deletes a label and removes it from every card. Returns what is needed to
 * undo it for a few seconds (same id, same cards).
 */
export async function deleteLabelWithUndo(labelId: string): Promise<{ ok: true; deleted: DeletedLabel } | { ok: false; error: string }> {
  await requireMe();
  if (!isId(labelId)) return { ok: false, error: "Unknown label." };
  const supabase = await supabaseServer();
  const { data: label } = await supabase.from("board_labels").select("id, board_id, name, color, position").eq("id", labelId).maybeSingle();
  if (!label) return { ok: false, error: "That label no longer exists." };
  const { data: uses } = await supabase.from("card_labels").select("card_id").eq("label_id", labelId);
  const { data, error } = await supabase.from("board_labels").delete().eq("id", labelId).select("id");
  if (error || !data?.length) return { ok: false, error: "Only managers and editors can delete labels." };
  await refresh(label.board_id);
  return {
    ok: true,
    deleted: {
      id: label.id, boardId: label.board_id, name: label.name, color: label.color as LabelColor, position: label.position,
      cardIds: (uses ?? []).map((u) => u.card_id),
    },
  };
}

/** Undo a delete: the label comes back with the same id on the cards that still exist. */
export async function restoreLabel(d: DeletedLabel): Promise<Result> {
  await requireMe();
  if (!isId(d.id) || !isId(d.boardId) || !isLabelColor(d.color) || !Array.isArray(d.cardIds) || !d.cardIds.every(isId)) return { ok: false, error: "Cannot undo." };
  const supabase = await supabaseServer();
  const { error } = await supabase.from("board_labels")
    .insert({ id: d.id, board_id: d.boardId, name: clean(d.name).slice(0, 40), color: d.color, position: Number(d.position) || 0 });
  if (error) return { ok: false, error: "The label could not be brought back." };
  if (d.cardIds.length) {
    // Only cards still on this board (a card may have moved or been deleted meanwhile).
    const { data: still } = await supabase.from("cards").select("id").in("id", d.cardIds.slice(0, 2000)).eq("board_id", d.boardId);
    const rows = (still ?? []).map((c) => ({ card_id: c.id, label_id: d.id }));
    if (rows.length) await supabase.from("card_labels").insert(rows);
  }
  await refresh(d.boardId);
  return { ok: true };
}

/** Colourblind friendly mode for the signed-in person (patterns on label colours). */
export async function setLabelPatterns(on: boolean): Promise<Result> {
  const me = await requireMe();
  const supabase = await supabaseServer();
  const { error } = await supabase.from("profiles").update({ label_patterns: Boolean(on) }).eq("id", me.id);
  if (error) return { ok: false, error: "The setting could not be saved." };
  return { ok: true };
}
