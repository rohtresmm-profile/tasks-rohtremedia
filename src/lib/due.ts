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
