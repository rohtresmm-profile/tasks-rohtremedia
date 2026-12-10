"use server";

// Phase 5: file uploads to the private Cloudflare R2 bucket.
//   1. startUpload: checks the person may edit the card and the file fits the
//      slot, then returns a signed upload link (15 minutes, fixed type).
//   2. The browser uploads straight to R2 (no size limit from our server).
//   3. finishUpload: checks the object really arrived with the right size and
//      type, replaces the slot's old file if any, and records the file.
//   removeFile: marks the file removed (kept in the card's history) and
//   deletes the stored object.
// Row-level security decides who may write; the database checks the type,
// size and key again.
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import { checkUpload, isUploadSlot, SINGLE_SLOTS, type UploadSlot } from "@/lib/file-rules";
import { removeStoredFiles } from "@/lib/file-store";
import { deleteR2, headR2, r2Ready, signR2 } from "@/lib/r2";
import { supabaseServer } from "@/lib/supabase/server";

type Fail = { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const NOT_CONNECTED = "File storage is not connected yet. Add the R2 settings to the server (docs/setup.md, step 6).";

async function editableCard(cardId: string) {
  const me = await requireMe();
  const supabase = await supabaseServer();
  const { data: card } = await supabase.from("cards").select("id, board_id, archived_at, boards(code)").eq("id", cardId).maybeSingle();
  if (!card) return null;
  let can = me.isOwner;
  if (!can) {
    const { data: m } = await supabase.from("board_members").select("role").eq("board_id", card.board_id).eq("user_id", me.id).maybeSingle();
    can = m?.role === "manager" || m?.role === "editor";
  }
  if (!can || card.archived_at) return null;
  return { me, supabase, boardId: card.board_id, code: (card.boards as { code: string } | null)?.code ?? "" };
}

const prefix = (boardId: string, cardId: string, slot: UploadSlot) => `boards/${boardId}/cards/${cardId}/${slot}/`;

export async function startUpload(cardId: string, slot: string, name: string, type: string, bytes: number):
  Promise<{ ok: true; url: string; key: string; mime: string } | Fail> {
  if (!isId(cardId) || !isUploadSlot(slot)) return { ok: false, error: "Unknown card or slot." };
  if (!r2Ready()) return { ok: false, error: NOT_CONNECTED };
  const fit = checkUpload(slot, String(name ?? ""), String(type ?? ""), Number(bytes));
  if (!fit.ok) return fit;
  const c = await editableCard(cardId);
  if (!c) return { ok: false, error: "You cannot add files to this card." };
  const key = `${prefix(c.boardId, cardId, slot)}${randomUUID().replace(/-/g, "")}${fit.ext ? `.${fit.ext}` : ""}`;
  return { ok: true, key, mime: fit.mime, url: signR2("PUT", key, { expires: 900, contentType: fit.mime }) };
}

export async function finishUpload(cardId: string, slot: string, key: string, name: string,
  meta: { width?: number | null; height?: number | null; duration?: number | null } = {}): Promise<{ ok: true } | Fail> {
  if (!isId(cardId) || !isUploadSlot(slot) || typeof key !== "string") return { ok: false, error: "Unknown card or slot." };
  if (!r2Ready()) return { ok: false, error: NOT_CONNECTED };
  const c = await editableCard(cardId);
  if (!c) return { ok: false, error: "You cannot add files to this card." };
  if (!key.startsWith(prefix(c.boardId, cardId, slot))) return { ok: false, error: "That upload does not belong to this card." };

  const head = await headR2(key);
  if (!head) return { ok: false, error: "The upload did not arrive. Please try again." };
  const fileName = String(name ?? "").trim().slice(0, 255) || "file";
  const fit = checkUpload(slot, fileName, head.type, head.bytes);
  if (!fit.ok) { await deleteR2(key); return fit; }

  const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 && v < 100000 ? Math.round(v) : null);
  const dur = typeof meta.duration === "number" && Number.isFinite(meta.duration) && meta.duration > 0 && meta.duration < 999999 ? Math.round(meta.duration * 100) / 100 : null;

  // Thumbnails A, B and C hold one file: the old one is marked replaced (its stored copy is removed below).
  // Voice-over, copyright screenshots and attachments hold many.
  let oldKeys: string[] = [];
  if (SINGLE_SLOTS.includes(slot)) {
    const { data: old } = await c.supabase.from("attachments")
      .update({ deleted_at: new Date().toISOString(), delete_reason: "replaced", is_current: false })
      .eq("card_id", cardId).eq("slot", slot).eq("is_current", true).is("deleted_at", null)
      .select("storage_key");
    oldKeys = (old ?? []).map((o) => o.storage_key);
  }

  const { error } = await c.supabase.from("attachments").insert({
    card_id: cardId, slot, storage_key: key, file_name: fileName, mime: fit.mime, bytes: head.bytes,
    width: int(meta.width), height: int(meta.height), duration_s: dur, uploaded_by: c.me.id,
  });
  if (error) {
    await deleteR2(key);
    return { ok: false, error: error.code === "42501" ? "You cannot add files to this card." : "Could not save the file. Please try again." };
  }
  if (oldKeys.length) await removeStoredFiles(oldKeys);
  revalidatePath(`/b/${c.code}`);
  return { ok: true };
}

export async function removeFile(fileId: string): Promise<{ ok: true } | Fail> {
  if (!isId(fileId)) return { ok: false, error: "Unknown file." };
  await requireMe();
  const supabase = await supabaseServer();
  const { data: f } = await supabase.from("attachments").select("card_id").eq("id", fileId).maybeSingle();
  if (!f) return { ok: false, error: "That file is already gone." };
  const c = await editableCard(f.card_id);
  if (!c) return { ok: false, error: "You cannot remove files from this card." };
  const { data, error } = await supabase.from("attachments")
    .update({ deleted_at: new Date().toISOString(), delete_reason: "manual", is_current: false })
    .eq("id", fileId).is("deleted_at", null).select("storage_key").maybeSingle();
  if (error || !data) return { ok: false, error: "Could not remove the file." };
  await removeStoredFiles([data.storage_key]);
  revalidatePath(`/b/${c.code}`);
  return { ok: true };
}
