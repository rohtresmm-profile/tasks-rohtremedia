// Power-Ups (2026-12-23): built-in add-ons a board switches on in
// Board menu → Power-Ups. Safe for the browser and the server.

export type PowerupKind = "discord" | "youtube" | "calendar" | "repeater" | "aging" | "voice";
export type AgingSpeed = "normal" | "fast";

/** What the board page knows about its Power-Ups. */
export type BoardPowerups = {
  discord: boolean;
  youtube: boolean;
  calendar: boolean;
  repeater: boolean;
  aging: AgingSpeed | null; // null: off
  voice: boolean; // Voice-over (ElevenLabs)
};
export const NO_POWERUPS: BoardPowerups = { discord: false, youtube: false, calendar: false, repeater: false, aging: null, voice: false };

export const POWERUPS: { kind: PowerupKind; name: string; blurb: string }[] = [
  { kind: "discord", name: "Discord alerts", blurb: "Post card updates to a Discord channel." },
  { kind: "youtube", name: "YouTube stats", blurb: "Views, likes and comments on published cards." },
  { kind: "voice", name: "Voice-over (ElevenLabs)", blurb: "Turn a card's script into a voice-over." },
  { kind: "calendar", name: "Calendar feed", blurb: "Due dates in Google Calendar or Outlook." },
  { kind: "repeater", name: "Card repeater", blurb: "Cards that copy themselves on a schedule." },
  { kind: "aging", name: "Card aging", blurb: "Cards nobody touches slowly fade." },
];

export const powerupName = (kind: string) => POWERUPS.find((p) => p.kind === kind)?.name ?? "a";

export const DISCORD_EVENTS: { value: string; label: string }[] = [
  { value: "card.created", label: "New card" },
  { value: "card.moved", label: "Card moved to another list" },
  { value: "card.ready_to_publish", label: "Ready to publish" },
  { value: "card.completed", label: "Card marked complete" },
  { value: "card.published", label: "Video published" },
  { value: "card.expiring", label: "15-day rule: deleted in 3 days" },
];
export const DISCORD_DEFAULT_EVENTS = ["card.ready_to_publish", "card.published", "card.expiring"];

/** Card aging: 0 fresh, 1–3 faded more and more. Normal: 1, 2 and 4 weeks; fast: 3, 7 and 14 days. */
export function ageLevel(activeAt: string | null, speed: AgingSpeed, now = Date.now()): 0 | 1 | 2 | 3 {
  if (!activeAt) return 0;
  const days = (now - new Date(activeAt).getTime()) / 86_400_000;
  const [a, b, c] = speed === "fast" ? [3, 7, 14] : [7, 14, 28];
  return days >= c ? 3 : days >= b ? 2 : days >= a ? 1 : 0;
}

// ---------------------------------------------------------------- card repeater
export type RepeatEvery = "day" | "week" | "month";
export type CardRepeat = {
  every: RepeatEvery;
  weekdays: number[]; // 0 = Sunday
  monthDay: number | null;
  hour: number; // 0–23, India time
  dueDays: number | null;
  nextAt: string;
};
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function hourText(h: number): string {
  const ampm = h < 12 ? "am" : "pm";
  const n = h % 12 === 0 ? 12 : h % 12;
  return `${n} ${ampm}`;
}

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

/** "Every Mon and Thu at 9 am" */
export function repeatText(r: Pick<CardRepeat, "every" | "weekdays" | "monthDay" | "hour">): string {
  const at = ` at ${hourText(r.hour)}`;
  if (r.every === "day") return `Every day${at}`;
  if (r.every === "month") return `Every month on the ${ordinal(r.monthDay ?? 1)}${at}`;
  const days = [...r.weekdays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => WEEKDAYS[d]);
  const list = days.length > 1 ? `${days.slice(0, -1).join(", ")} and ${days[days.length - 1]}` : days[0] ?? "";
  return `Every ${list}${at}`;
}

/** "12.3K" */
export function compactCount(n: number | null | undefined): string {
  if (n == null) return "–";
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}
