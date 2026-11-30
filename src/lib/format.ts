// Dates for the interface. Shown in India time (the team's time zone, taken
// from the owner's machine settings; change APP_TIME_ZONE if that changes).
export const APP_TIME_ZONE = "Asia/Kolkata";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: APP_TIME_ZONE });
const DATE_TIME = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE,
});

export function fmtDate(iso: string | null | undefined): string {
  return iso ? DATE.format(new Date(iso)) : "—";
}
export function fmtDateTime(iso: string | null | undefined): string {
  return iso ? DATE_TIME.format(new Date(iso)) : "—";
}

/** "just now", "5 min ago", "3 h ago", "2 days ago", then the date. */
export function fmtAgo(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "Never";
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} day${s < 172800 ? "" : "s"} ago`;
  return fmtDate(iso);
}

/** Days until an ISO date (negative when it has passed). */
export function daysUntil(iso: string | null | undefined, now = Date.now()): number | null {
  return iso ? Math.ceil((new Date(iso).getTime() - now) / 86_400_000) : null;
}
