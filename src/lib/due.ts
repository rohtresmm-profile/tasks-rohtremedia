// Due dates. Stored as timestamptz; shown and picked in India time
// (Asia/Kolkata is UTC+05:30 all year, no daylight saving), the team's zone
// (see APP_TIME_ZONE in src/lib/format.ts).
const IST_OFFSET = "+05:30";
const PARTS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const SHORT = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });

/** "2026-12-04" and "18:00" in India time for an ISO instant. */
export function istParts(iso: string): { date: string; time: string } {
  const p = Object.fromEntries(PARTS.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** ISO instant for a date and time typed in India time. */
export function istToIso(date: string, time = "18:00"): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const d = new Date(`${date}T${time}:00${IST_OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export type DueState = "overdue" | "soon" | "later" | "done";

/** Overdue (past), soon (within 24 hours) or later; "done" when the card is in the Done list. */
export function dueState(iso: string, inDone: boolean, now = Date.now()): DueState {
  if (inDone) return "done";
  const t = new Date(iso).getTime();
  if (t < now) return "overdue";
  if (t - now < 86_400_000) return "soon";
  return "later";
}

export const dueShort = (iso: string) => SHORT.format(new Date(iso));

// ---------------------------------------------------------------- start, recurring, reminder (2026-12-17)
/** How a card's due date repeats; the database moves a passed due date on (private.notify_due_soon). */
export type Repeat = "never" | "daily" | "weekly" | "monthly" | "yearly";
export const REPEATS: { value: Repeat; label: string }[] = [
  { value: "never", label: "Never" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
];
/** Minutes before the due time that card members are reminded; null = no reminder. */
export const REMINDERS: { value: string; label: string }[] = [
  { value: "none", label: "None" },
  { value: "0", label: "At time of due date" },
  { value: "5", label: "5 minutes before" },
  { value: "10", label: "10 minutes before" },
  { value: "15", label: "15 minutes before" },
  { value: "60", label: "1 hour before" },
  { value: "120", label: "2 hours before" },
  { value: "1440", label: "1 day before" },
  { value: "2880", label: "2 days before" },
];
export const REMINDER_MINUTES = [0, 5, 10, 15, 60, 120, 1440, 2880];
/** Extra date settings of a card, saved together with the due date. */
export type DateMore = { start: string | null; repeat: Repeat; reminder: number | null };
