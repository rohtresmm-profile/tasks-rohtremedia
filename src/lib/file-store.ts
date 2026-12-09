import "server-only";

// Stored files (thumbnails, voice-over, copyright screenshots, attachments)
// live in Cloudflare R2 (Phase 5). Places that delete a card, a file or a
// whole board call removeStoredFiles with the storage keys, so the files leave
// R2 together with their database rows. As a backstop, database triggers queue
// the key of every deleted or removed file in storage_deletions, whatever path
// deleted it (the 15-day rule, cascades); drainStorageQueue empties that queue
// (called by /api/cron/storage and after each removal).
//
// Without R2 settings nothing can be stored, so there is nothing to remove:
// the keys are reported as "not connected" and stay queued.
import { deleteR2, r2Ready } from "./r2";
import { supabaseAdmin } from "./supabase/admin";

export type RemoveResult = { removed: number; notConnected: number; failed: number };

async function inBatches<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

export async function removeStoredFiles(keys: string[]): Promise<RemoveResult> {
  const list = [...new Set(keys.filter((k) => typeof k === "string" && k.length > 0))];
  if (!list.length) return { removed: 0, notConnected: 0, failed: 0 };
  if (!r2Ready()) return { removed: 0, notConnected: list.length, failed: 0 };
  const gone: string[] = [];
  await inBatches(list, 8, async (key) => {
    try { if (await deleteR2(key)) gone.push(key); } catch { /* stays queued; retried later */ }
  });
  if (gone.length && process.env.SUPABASE_SECRET_KEY) {
    // Keys removed from R2 leave the queue (if a trigger had queued them).
    const admin = supabaseAdmin();
    for (let i = 0; i < gone.length; i += 200) await admin.from("storage_deletions").delete().in("key", gone.slice(i, i + 200));
  }
  return { removed: gone.length, notConnected: 0, failed: list.length - gone.length };
}

/** Removes up to `limit` queued files from R2, oldest first. */
export async function drainStorageQueue(limit = 500): Promise<RemoveResult & { queued: number }> {
  if (!r2Ready() || !process.env.SUPABASE_SECRET_KEY) return { removed: 0, notConnected: 0, failed: 0, queued: 0 };
  const admin = supabaseAdmin();
  const { data } = await admin.from("storage_deletions").select("key").order("queued_at").limit(limit);
  const keys = (data ?? []).map((r) => r.key);
  const r = await removeStoredFiles(keys);
  return { ...r, queued: keys.length };
}
