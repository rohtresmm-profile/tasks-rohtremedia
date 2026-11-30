"use server";

// Phase 4.5D: the personal Inbox. Each person only ever reads and writes their
// own items (row-level security on inbox_items). Moving an item to a board
// creates a normal card there (create_card: next number, editors only) and
// then removes the item from the inbox.
import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export type InboxItem = { id: string; title: string; createdAt: string; archived: boolean };

export async function listInbox(archived: boolean): Promise<InboxItem[]> {
  await requireMe();
  const supabase = await supabaseServer();
  const q = supabase.from("inbox_items").select("id, title, created_at, archived_at").order("created_at", { ascending: false }).limit(300);
  const { data } = archived ? await q.not("archived_at", "is", null) : await q.is("archived_at", null);
  return (data ?? []).map((i) => ({ id: i.id, title: i.title, createdAt: i.created_at, archived: Boolean(i.archived_at) }));
}

export async function addInbox(title: string): Promise<{ ok: true; item: InboxItem } | { ok: false; error: string }> {
  await requireMe();
  const t = title.replace(/\s+/g, " ").trim();
  if (t.length < 1 || t.length > 200) return { ok: false, error: "Write 1 to 200 characters." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("inbox_items").insert({ title: t }).select("id, title, created_at").single();
  if (error || !data) return { ok: false, error: "Could not save it." };
  return { ok: true, item: { id: data.id, title: data.title, createdAt: data.created_at, archived: false } };
}

export async function setInboxArchived(id: string, archived: boolean): Promise<{ ok: boolean }> {
  await requireMe();
  if (!UUID.test(id)) return { ok: false };
  const supabase = await supabaseServer();
  const { error } = await supabase.from("inbox_items").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id);
  return { ok: !error };
}

export async function deleteInbox(id: string): Promise<{ ok: boolean }> {
  await requireMe();
  if (!UUID.test(id)) return { ok: false };
  const supabase = await supabaseServer();
  const { error } = await supabase.from("inbox_items").delete().eq("id", id);
  return { ok: !error };
}

/** Turns an inbox item into a card at the end of a list, then removes it from the inbox. */
export async function moveInboxToList(id: string, listId: string): Promise<{ ok: true; code: string; number: number } | { ok: false; error: string }> {
  await requireMe();
  if (!UUID.test(id) || !UUID.test(listId)) return { ok: false, error: "Pick a list." };
  const supabase = await supabaseServer();
  const { data: item } = await supabase.from("inbox_items").select("title").eq("id", id).maybeSingle();
  if (!item) return { ok: false, error: "That item is gone." };
  const title = item.title.replace(/[<>]/g, "").slice(0, 100).trim() || "Untitled";
  const { data: card, error } = await supabase.rpc("create_card", { p_list: listId, p_title: title });
  if (error || !card) {
    return { ok: false, error: error && ["42501", "22023", "P0002"].includes(error.code ?? "") ? error.message : "Could not add it to that list." };
  }
  await supabase.from("inbox_items").delete().eq("id", id);
  const { data: board } = await supabase.from("boards").select("code").eq("id", card.board_id).maybeSingle();
  if (board) revalidatePath(`/b/${board.code}`);
  return { ok: true, code: board?.code ?? "", number: card.number };
}
