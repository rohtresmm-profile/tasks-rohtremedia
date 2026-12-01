// Phase 6: the 15-day rule (database: 20261201170000_expiry_15_days.sql).
// A card is deleted 15 days after it is ticked complete, enters a Done list or
// is archived (whichever is first); an archived list 15 days after archiving.
export const EXPIRY_DAYS = 15;
export const KEEP_MAX = 2;

/** Whole days left until an ISO time (0 on the last day; negative once past). */
export function daysLeft(iso: string, now = Date.now()): number {
  return Math.ceil((new Date(iso).getTime() - now) / 86_400_000);
}

export const EXPIRY_REASON: Record<string, string> = {
  complete: "it is marked complete",
  done: "it is in the Done list",
  archived: "it is archived",
};

/** Restore-by date of an archived list. */
export const listExpiresAt = (archivedAt: string) => new Date(new Date(archivedAt).getTime() + EXPIRY_DAYS * 86_400_000).toISOString();
