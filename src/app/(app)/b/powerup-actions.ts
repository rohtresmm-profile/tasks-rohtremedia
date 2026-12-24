"use server";

// Power-Ups (2026-12-23). Run as the signed-in person: the SQL functions in
// 20261223100000_power_ups.sql check that only board admins switch Power-Ups
// and that card editors set repeats.
import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import { appUrl } from "@/lib/app-url";
import { supabaseServer } from "@/lib/supabase/server";
import { refreshYoutubeStats, youtubeReady } from "@/lib/youtube-stats";
import { DISCORD_EVENTS, type AgingSpeed, type CardRepeat, type PowerupKind, type RepeatEvery } from "@/lib/powerups";

type Result = { ok: true } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const KINDS: PowerupKind[] = ["discord", "youtube", "calendar", "repeater", "aging", "voice"];

function say(e: { code?: string; message?: string } | null, fallback: string) {
  if (e && ["42501", "P0002", "22023", "P0001"].includes(e.code ?? "")) return e.message ?? fallback;
  return fallback;
}

async function refreshBoard(boardId: string) {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("boards").select("code").eq("id", boardId).maybeSingle();
  if (data) revalidatePath(`/b/${data.code}`);
}

export type DiscordHook = { id: string; name: string; hint: string; events: string[]; lastStatus: string | null; lastAt: string | null };

export type PowerupState = {
  on: Record<PowerupKind, boolean>;
  aging: AgingSpeed;
  discord: DiscordHook[]; // board admins only (empty for others)
  calendarUrl: string | null;
  youtubeKey: boolean; // YOUTUBE_API_KEY is set on the server
  repeats: { cardId: string; number: number; title: string; every: RepeatEvery; weekdays: number[]; monthDay: number | null; hour: number; nextAt: string }[];
};

/** Everything the Power-Ups panel shows. */
export async function loadPowerups(boardId: string): Promise<{ ok: true; state: PowerupState } | { ok: false; error: string }> {
  await requireMe();
  if (!isId(boardId)) return { ok: false, error: "That board no longer exists." };
  const supabase = await supabaseServer();
  const [{ data: rows }, { data: details, error }, { data: reps }] = await Promise.all([
    supabase.from("board_powerups").select("kind, enabled, settings").eq("board_id", boardId),
    supabase.rpc("powerup_details", { p_board: boardId }),
    supabase.from("card_repeats").select("card_id, every, weekdays, month_day, at_hour, next_at, cards(number, title_a, title_b, title_c, title_chosen)")
      .eq("board_id", boardId).order("next_at"),
  ]);
  if (error) return { ok: false, error: say(error, "Could not load the Power-Ups.") };
  const d = (details ?? {}) as {
    calendar_token?: string | null;
    discord_hooks?: { id: string; name: string; hint: string; events: string[]; last_status: string | null; last_at: string | null }[] | null;
  };
  const on = Object.fromEntries(KINDS.map((k) => [k, false])) as Record<PowerupKind, boolean>;
  let aging: AgingSpeed = "normal";
  for (const r of rows ?? []) {
    if (!KINDS.includes(r.kind as PowerupKind)) continue;
    on[r.kind as PowerupKind] = r.enabled;
    const s = (r.settings ?? {}) as Record<string, unknown>;
    if (r.kind === "aging" && s.speed === "fast") aging = "fast";
  }
  const base = await appUrl();
  return {
    ok: true,
    state: {
      on,
      aging,
      discord: (d.discord_hooks ?? []).map((h) => ({
        id: h.id, name: h.name, hint: h.hint, lastStatus: h.last_status, lastAt: h.last_at,
        events: (h.events ?? []).filter((e) => DISCORD_EVENTS.some((x) => x.value === e)),
      })),
      calendarUrl: d.calendar_token ? `${base}/api/calendar/${d.calendar_token}.ics` : null,
      youtubeKey: await youtubeReady(),
      repeats: (reps ?? []).map((r) => {
        const c = r.cards as { number: number; title_a: string | null; title_b: string | null; title_c: string | null; title_chosen: string | null } | null;
        const t = c ? (c.title_chosen === "b" ? c.title_b : c.title_chosen === "c" ? c.title_c : c.title_a) || c.title_a || "Untitled" : "Untitled";
        return { cardId: r.card_id, number: c?.number ?? 0, title: t, every: r.every as RepeatEvery, weekdays: r.weekdays, monthDay: r.month_day, hour: r.at_hour, nextAt: r.next_at };
      }),
    },
  };
}

export async function setPowerup(boardId: string, kind: PowerupKind, enabled: boolean,
  settings?: { speed?: AgingSpeed } | { voice_id: string; voice_name: string; model_id: string }): Promise<Result> {
  await requireMe();
  if (!isId(boardId) || !KINDS.includes(kind)) return { ok: false, error: "Unknown Power-Up." };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("set_powerup", { p_board: boardId, p_kind: kind, p_enabled: enabled, p_settings: settings ?? undefined });
  if (error) return { ok: false, error: say(error, "Could not change the Power-Up.") };
  if (kind === "youtube" && enabled) await refreshYoutubeStats(boardId, true).catch(() => 0);
  await refreshBoard(boardId);
  return { ok: true };
}

const cleanEvents = (events: string[]) => events.filter((e) => DISCORD_EVENTS.some((x) => x.value === e));
const baseUrl = async () => { const b = await appUrl(); return /^https?:\/\//.test(b) ? b : ""; };

/** Adds a Discord webhook to the board (switches Discord alerts on). */
export async function addDiscordHook(boardId: string, name: string, url: string, events: string[]): Promise<Result> {
  await requireMe();
  if (!isId(boardId)) return { ok: false, error: "That board no longer exists." };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("powerup_discord_add", {
    p_board: boardId, p_name: name.trim(), p_url: url.trim(), p_events: cleanEvents(events), p_base: await baseUrl(),
  });
  if (error) return { ok: false, error: say(error, "Could not add the webhook.") };
  await refreshBoard(boardId);
  return { ok: true };
}

/** Renames a webhook, changes its updates, or its link (empty keeps the link). Also points its card links at this site. */
export async function updateDiscordHook(hookId: string, name: string, url: string, events: string[]): Promise<Result> {
  await requireMe();
  if (!isId(hookId)) return { ok: false, error: "That webhook no longer exists." };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("powerup_discord_update", {
    p_hook: hookId, p_name: name.trim(), p_url: url.trim(), p_events: cleanEvents(events), p_base: await baseUrl(),
  });
  return error ? { ok: false, error: say(error, "Could not save the webhook.") } : { ok: true };
}

export async function testDiscordHook(hookId: string): Promise<Result> {
  await requireMe();
  if (!isId(hookId)) return { ok: false, error: "That webhook no longer exists." };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("powerup_discord_test_hook", { p_hook: hookId });
  return error ? { ok: false, error: say(error, "Could not send the test message.") } : { ok: true };
}

/** Deletes one Discord webhook from the board (Discord alerts switch off when none is left). */
export async function removeDiscordHook(boardId: string, hookId: string): Promise<Result> {
  await requireMe();
  if (!isId(boardId) || !isId(hookId)) return { ok: false, error: "That webhook no longer exists." };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("powerup_discord_remove_hook", { p_hook: hookId });
  if (error) return { ok: false, error: say(error, "Could not delete the webhook.") };
  await refreshBoard(boardId);
  return { ok: true };
}

export async function resetCalendarLink(boardId: string): Promise<Result> {
  await requireMe();
  if (!isId(boardId)) return { ok: false, error: "That board no longer exists." };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("powerup_calendar_reset", { p_board: boardId });
  return error ? { ok: false, error: say(error, "Could not make a new link.") } : { ok: true };
}

export async function refreshYoutube(boardId: string): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  await requireMe();
  if (!isId(boardId)) return { ok: false, error: "That board no longer exists." };
  if (!(await youtubeReady())) return { ok: false, error: "The YouTube API key is not set on the server yet." };
  const supabase = await supabaseServer();
  const { data: rows } = await supabase.from("board_powerups").select("enabled").eq("board_id", boardId).eq("kind", "youtube").maybeSingle();
  if (!rows?.enabled) return { ok: false, error: "Switch on YouTube stats first." };
  try {
    const count = await refreshYoutubeStats(boardId, true);
    await refreshBoard(boardId);
    return { ok: true, count };
  } catch {
    return { ok: false, error: "YouTube did not answer. Check the API key and try again later." };
  }
}

// ---------------------------------------------------------------- card repeater
export async function loadCardRepeat(cardId: string): Promise<CardRepeat | null> {
  await requireMe();
  if (!isId(cardId)) return null;
  const supabase = await supabaseServer();
  const { data: r } = await supabase.from("card_repeats").select("every, weekdays, month_day, at_hour, due_days, next_at").eq("card_id", cardId).maybeSingle();
  return r ? { every: r.every as RepeatEvery, weekdays: r.weekdays, monthDay: r.month_day, hour: r.at_hour, dueDays: r.due_days, nextAt: r.next_at } : null;
}

export async function setCardRepeat(cardId: string, r: Omit<CardRepeat, "nextAt">): Promise<{ ok: true; nextAt: string } | { ok: false; error: string }> {
  await requireMe();
  if (!isId(cardId)) return { ok: false, error: "That card no longer exists." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("set_card_repeat", {
    p_card: cardId, p_every: r.every, p_weekdays: r.weekdays, p_month_day: r.monthDay ?? (null as unknown as number), p_hour: r.hour,
    p_due_days: r.dueDays ?? (null as unknown as number), p_tz: "Asia/Kolkata",
  });
  if (error || !data) return { ok: false, error: say(error, "Could not save the repeat.") };
  const { data: c } = await supabase.from("cards").select("board_id").eq("id", cardId).maybeSingle();
  if (c) await refreshBoard(c.board_id);
  return { ok: true, nextAt: data };
}

export async function clearCardRepeat(cardId: string): Promise<Result> {
  await requireMe();
  if (!isId(cardId)) return { ok: false, error: "That card no longer exists." };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("clear_card_repeat", { p_card: cardId });
  if (error) return { ok: false, error: say(error, "Could not stop the repeat.") };
  const { data: c } = await supabase.from("cards").select("board_id").eq("id", cardId).maybeSingle();
  if (c) await refreshBoard(c.board_id);
  return { ok: true };
}

