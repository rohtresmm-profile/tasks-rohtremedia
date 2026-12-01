import "server-only";

// Stored files (thumbnails, voice-over MP3, copyright screenshots, image
// attachments) live in Cloudflare R2 from Phase 5. Every place that deletes a
// card, a file or a whole board calls removeStoredFiles with the storage keys,
// so the files leave R2 together with their database rows. As a backstop, a
// database trigger (attachments_queue_delete) queues the key of every deleted
// file record in storage_deletions, whatever path deleted it.
//
// Today no storage is connected (no R2 keys in .env.local and no uploads yet),
// so nothing can be stored and there is nothing to remove: the function
// reports the keys as "not connected". Phase 5 replaces the body with an R2
// DeleteObjects call (up to 1,000 keys per request) and retries.

export type RemoveResult = { removed: number; notConnected: number };

export async function removeStoredFiles(keys: string[]): Promise<RemoveResult> {
  const list = [...new Set(keys.filter((k) => typeof k === "string" && k.length > 0))];
  if (!list.length) return { removed: 0, notConnected: 0 };
  // Phase 5: delete `list` from the R2 bucket here.
  return { removed: 0, notConnected: list.length };
}
