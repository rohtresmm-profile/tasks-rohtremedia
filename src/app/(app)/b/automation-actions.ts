"use server";

// Board automation rules (see supabase/migrations/20261202100000_automation_notifications.sql).
// Managers and admins save rules; the database checks again and runs them.
import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
type Result = { ok: true } | { ok: false; error: string };

function say(e: { code?: string; message?: string } | null, fallback: string) {
  if (e && ["42501", "P0002", "22023", "P0001"].includes(e.code ?? "")) return e.message ?? fallback;
  if (e?.code === "23514") return "The \"when\" list and the target list must be different.";
  return fallback;
}

export type RuleInput = {
  triggerKind: "added" | "moved_into";
  triggerList: string;
  triggerBy: "anyone" | "me";
  actionKind: "move" | "copy";
  actionList: string;
  actionPlace: "top" | "bottom";
};

export type Rule = RuleInput & {
  id: string;
  enabled: boolean;
  createdBy: string | null;
  createdByName: string;
  runCount: number;
  lastRunAt: string | null;
  lastError: string | null;
};

function valid(r: RuleInput): string | null {
  if (!["added", "moved_into"].includes(r.triggerKind) || !["anyone", "me"].includes(r.triggerBy)) return "Pick when the rule runs.";
  if (!["move", "copy"].includes(r.actionKind) || !["top", "bottom"].includes(r.actionPlace)) return "Pick what the rule does.";
  if (!isId(r.triggerList)) return "Pick the list for \"when\".";
  if (!isId(r.actionList)) return "Pick the list to move or copy to.";
  if (r.triggerList === r.actionList) return "The \"when\" list and the target list must be different.";
  return null;
}

const row = (r: RuleInput) => ({
  trigger_kind: r.triggerKind, trigger_list: r.triggerList, trigger_by: r.triggerBy,
  action_kind: r.actionKind, action_list: r.actionList, action_place: r.actionPlace,
});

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
    triggerKind: r.trigger_kind as Rule["triggerKind"],
    triggerList: r.trigger_list,
    triggerBy: r.trigger_by as Rule["triggerBy"],
    actionKind: r.action_kind as Rule["actionKind"],
    actionList: r.action_list,
    actionPlace: r.action_place as Rule["actionPlace"],
    enabled: r.enabled,
    createdBy: r.created_by,
    createdByName: (r.created_by && name.get(r.created_by)) || "Someone",
    runCount: r.run_count,
    lastRunAt: r.last_run_at,
    lastError: r.last_error,
  }));
}

export async function saveRule(boardId: string, input: RuleInput, ruleId?: string): Promise<Result> {
  const me = await requireMe();
  if (!isId(boardId) || (ruleId !== undefined && !isId(ruleId))) return { ok: false, error: "Unknown board." };
  const bad = valid(input);
  if (bad) return { ok: false, error: bad };
  const supabase = await supabaseServer();
  const { data, error } = ruleId
    ? await supabase.from("automation_rules").update(row(input)).eq("id", ruleId).eq("board_id", boardId).select("id").maybeSingle()
    : await supabase.from("automation_rules").insert({ board_id: boardId, ...row(input) }).select("id").maybeSingle();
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
