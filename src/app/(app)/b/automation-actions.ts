"use server";

// Board automation rules (supabase/migrations/20261202110000_automation_v2.sql).
// Managers and admins save rules; the database checks again and runs them.
import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import { ruleProblem, TRIGGERS, type Action, type Trigger } from "@/lib/automation";
import type { Json } from "@/lib/database.types";
import { supabaseServer } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
type Result = { ok: true } | { ok: false; error: string };

function say(e: { code?: string; message?: string } | null, fallback: string) {
  if (e && ["42501", "P0002", "22023", "P0001", "23514"].includes(e.code ?? "")) return e.code === "23514" ? "That rule is not complete." : e.message ?? fallback;
  return fallback;
}

export type Rule = {
  id: string;
  trigger: Trigger;
  actions: Action[];
  enabled: boolean;
  createdBy: string | null;
  createdByName: string;
  runCount: number;
  lastRunAt: string | null;
  lastError: string | null;
};

/** Keep only the keys each part uses, with the right types. */
function cleanTrigger(t: Trigger): Trigger {
  const need = TRIGGERS[t.type]?.need;
  const out: Trigger = { type: t.type, by: t.by === "me" ? "me" : "anyone" };
  if (need === "list" && isId(t.list)) out.list = t.list;
  if (need === "label" && isId(t.label)) out.label = t.label;
  if (need === "field" && isId(t.field)) out.field = t.field;
  if (need === "member" && (isId(t.member) || t.member === "maker")) out.member = t.member;
  if (t.type === "schedule") {
    out.every = t.every === "week" || t.every === "month" ? t.every : "day";
    out.hour = Math.max(0, Math.min(23, Math.round(Number(t.hour) || 0)));
    if (out.every === "week") out.days = [...new Set((t.days ?? []).map(Number).filter((d) => d >= 1 && d <= 7))].sort();
    if (out.every === "month") out.day = Math.max(1, Math.min(28, Math.round(Number(t.day) || 1)));
    if (isId(t.list)) out.list = t.list;
  }
  if (t.type === "card_button" || t.type === "board_button") {
    out.name = String(t.name ?? "").replace(/\s+/g, " ").trim().slice(0, 30);
    if (t.type === "board_button" && isId(t.list)) out.list = t.list;
  }
  if (t.type === "due") {
    out.amount = Math.max(0, Math.min(365, Math.round(Number(t.amount) || 0)));
    out.unit = t.unit === "hours" ? "hours" : "days";
    out.when = t.when === "after" ? "after" : "before";
    out.open_only = t.open_only !== false;
    if (isId(t.list)) out.list = t.list;
  }
  return out;
}
function cleanAction(a: Action): Action {
  const out: Action = { type: a.type };
  if (a.type === "move" || a.type === "copy") { if (isId(a.list)) out.list = a.list; out.place = a.place === "bottom" ? "bottom" : "top"; }
  if ((a.type === "add_label" || a.type === "remove_label") && isId(a.label)) out.label = a.label;
  if ((a.type === "add_member" || a.type === "remove_member") && (isId(a.member) || a.member === "maker")) out.member = a.member;
  if (a.type === "set_due") out.days = Math.max(0, Math.min(365, Math.round(Number(a.days) || 0)));
  if (a.type === "comment") out.text = String(a.text ?? "").trim().slice(0, 1000);
  if (a.type === "create_card") { if (isId(a.list)) out.list = a.list; out.text = String(a.text ?? "").replace(/\s+/g, " ").trim().slice(0, 100); }
  return out;
}

async function boardCode(boardId: string) {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("boards").select("code").eq("id", boardId).maybeSingle();
  return data?.code ?? null;
}

export async function loadRules(boardId: string): Promise<Rule[]> {
  await requireMe();
  if (!isId(boardId)) return [];
  const supabase = await supabaseServer();
  const { data } = await supabase.from("automation_rules").select("*").eq("board_id", boardId).order("created_at");
  const ids = [...new Set((data ?? []).map((r) => r.created_by).filter((x): x is string => Boolean(x)))];
  const { data: people } = ids.length ? await supabase.from("profiles").select("id, name, email").in("id", ids) : { data: [] };
  const name = new Map((people ?? []).map((p) => [p.id, p.name || p.email]));
  return (data ?? []).map((r) => ({
    id: r.id,
    trigger: r.trigger as unknown as Trigger,
    actions: (Array.isArray(r.actions) ? r.actions : []) as unknown as Action[],
    enabled: r.enabled,
    createdBy: r.created_by,
    createdByName: (r.created_by && name.get(r.created_by)) || "Someone",
    runCount: r.run_count,
    lastRunAt: r.last_run_at,
    lastError: r.last_error,
  }));
}

export async function saveRule(boardId: string, trigger: Trigger, actions: Action[], ruleId?: string): Promise<Result> {
  const me = await requireMe();
  if (!isId(boardId) || (ruleId !== undefined && !isId(ruleId))) return { ok: false, error: "Unknown board." };
  if (!trigger || !(trigger.type in TRIGGERS) || !Array.isArray(actions)) return { ok: false, error: "That rule is not complete." };
  const t = cleanTrigger(trigger);
  const acts = actions.map(cleanAction);
  const bad = ruleProblem(t, acts);
  if (bad) return { ok: false, error: bad };
  const row = { trigger: t as unknown as NonNullable<Json>, actions: acts as unknown as NonNullable<Json> };
  const supabase = await supabaseServer();
  const { data, error } = ruleId
    ? await supabase.from("automation_rules").update(row).eq("id", ruleId).eq("board_id", boardId).select("id").maybeSingle()
    : await supabase.from("automation_rules").insert({ board_id: boardId, ...row }).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "Only managers and admins can save rules on this board.") };
  await supabase.from("activity").insert({ board_id: boardId, actor_id: me.id, action: ruleId ? "automation.edit" : "automation.create", data: {} });
  const code = await boardCode(boardId);
  if (code) revalidatePath(`/b/${code}`);
  return { ok: true };
}

export async function setRuleEnabled(ruleId: string, enabled: boolean): Promise<Result> {
  await requireMe();
  if (!isId(ruleId)) return { ok: false, error: "Unknown rule." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("automation_rules").update({ enabled }).eq("id", ruleId).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "Only managers and admins can change rules.") };
  return { ok: true };
}

export async function deleteRule(ruleId: string): Promise<Result> {
  const me = await requireMe();
  if (!isId(ruleId)) return { ok: false, error: "Unknown rule." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("automation_rules").delete().eq("id", ruleId).select("board_id").maybeSingle();
  if (error || !data) return { ok: false, error: say(error, "Only managers and admins can delete rules.") };
  await supabase.from("activity").insert({ board_id: data.board_id, actor_id: me.id, action: "automation.delete", data: {} });
  return { ok: true };
}

/** Run a scheduled rule right away (managers). */
export async function runRuleNow(ruleId: string): Promise<{ ok: true; n: number } | { ok: false; error: string }> {
  await requireMe();
  if (!isId(ruleId)) return { ok: false, error: "Unknown rule." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("run_rule_now", { p_rule: ruleId });
  if (error) return { ok: false, error: say(error, "Could not run the rule.") };
  if (data === -1) return { ok: false, error: "The rule could not run. The reason is shown on the rule." };
  return { ok: true, n: data ?? 0 };
}

type Press = { ok: true; n: number } | { ok: false; error: string };

async function pressed(boardId: string | null) {
  if (!boardId) return;
  const code = await boardCode(boardId);
  if (code) revalidatePath(`/b/${code}`);
}

/** Press a card button: its actions run on this card. */
export async function pressCardButton(ruleId: string, cardId: string): Promise<Press> {
  await requireMe();
  if (!isId(ruleId) || !isId(cardId)) return { ok: false, error: "Unknown button." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("press_card_button", { p_rule: ruleId, p_card: cardId });
  if (error) return { ok: false, error: say(error, "The button could not run.") };
  const r = (data ?? {}) as { ok?: boolean; n?: number; error?: string };
  const { data: card } = await supabase.from("cards").select("board_id").eq("id", cardId).maybeSingle();
  await pressed(card?.board_id ?? null);
  return r.ok ? { ok: true, n: r.n ?? 0 } : { ok: false, error: r.error ?? "The button could not run." };
}

/** Press a board button: its actions run on the cards of its list (and it may create a card). */
export async function pressBoardButton(ruleId: string): Promise<Press> {
  await requireMe();
  if (!isId(ruleId)) return { ok: false, error: "Unknown button." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("press_board_button", { p_rule: ruleId });
  if (error) return { ok: false, error: say(error, "The button could not run.") };
  const r = (data ?? {}) as { ok?: boolean; n?: number; error?: string };
  const { data: rule } = await supabase.from("automation_rules").select("board_id").eq("id", ruleId).maybeSingle();
  await pressed(rule?.board_id ?? null);
  return r.ok ? { ok: true, n: r.n ?? 0 } : { ok: false, error: r.error ?? "The button could not run." };
}
