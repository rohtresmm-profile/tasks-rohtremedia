"use server";

// Phase 4.7C: comments on a card. Plain text; links are shown as links.
// The database decides: managers and editors write, clients read, only the
// author edits, the author or a manager deletes.
import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const COMMENT_MAX = 5000; // same as the database check and src/lib/activity.ts

/** Keeps new lines; drops other control characters; at most 2 empty lines in a row. */
function clean(body: string) {
  return String(body ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function refreshCardBoard(cardId: string) {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("cards").select("boards(code)").eq("id", cardId).maybeSingle();
  const code = (data?.boards as { code: string } | null)?.code;
  if (code) revalidatePath(`/b/${code}`);
}

export async function addComment(cardId: string, body: string): Promise<Result> {
  const me = await requireMe();
  const b = clean(body);
  if (!isId(cardId)) return { ok: false, error: "Unknown card." };
  if (!b) return { ok: false, error: "Write something first." };
  if (b.length > COMMENT_MAX) return { ok: false, error: `Comments can have up to ${COMMENT_MAX.toLocaleString("en-US")} characters.` };
  const supabase = await supabaseServer();
  const { error } = await supabase.from("comments").insert({ card_id: cardId, author_id: me.id, body: b });
  if (error) return { ok: false, error: "Only managers and editors can comment on this board." };
  await refreshCardBoard(cardId);
  return { ok: true };
}

export async function editComment(commentId: string, body: string): Promise<Result> {
  const me = await requireMe();
  const b = clean(body);
  if (!isId(commentId)) return { ok: false, error: "Unknown comment." };
  if (!b) return { ok: false, error: "A comment cannot be empty. Delete it instead." };
  if (b.length > COMMENT_MAX) return { ok: false, error: `Comments can have up to ${COMMENT_MAX.toLocaleString("en-US")} characters.` };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("comments").update({ body: b }).eq("id", commentId).eq("author_id", me.id).select("card_id").maybeSingle();
  if (error || !data) return { ok: false, error: "You can only edit your own comments." };
  await refreshCardBoard(data.card_id);
  return { ok: true };
}

export async function deleteComment(commentId: string): Promise<Result> {
  await requireMe();
  if (!isId(commentId)) return { ok: false, error: "Unknown comment." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("comments").delete().eq("id", commentId).select("card_id");
  if (error || !data?.length) return { ok: false, error: "You can delete your own comments (managers can delete any)." };
  await refreshCardBoard(data[0].card_id);
  return { ok: true };
}
