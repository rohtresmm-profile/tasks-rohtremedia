"use server";

// Phase 4.7B: custom field actions. They run as the signed-in person, so the
// database rules decide: managers (and admins) define fields and options;
// managers and editors set values on cards; clients read only. Every input is
// checked here as well, and again by the database.
import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import {
  cleanFieldText, DEFAULT_FIELDS, FIELD_NAME_MAX, isFieldType, NUMBER_MAX, OPTION_NAME_MAX, SUGGESTED_FIELDS, TEXT_VALUE_MAX,
  type CustomField, type FieldOption, type FieldType, type ValueInput,
} from "@/lib/custom-fields";
import { seedFields } from "@/lib/custom-fields-seed";
import { isLabelColor, type LabelColor } from "@/lib/labels";
import { supabaseServer } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const MANAGERS_ONLY = "Only board managers can change the fields.";

function say(e: { code?: string; message?: string } | null, fallback: string) {
  if (e?.code === "23514" && e.message && !e.message.includes("violates")) return e.message; // our own trigger messages
  if (e?.code === "23514") return "That value is not allowed here.";
  return fallback;
}

async function refreshBoard(boardId: string) {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("boards").select("code").eq("id", boardId).maybeSingle();
  if (data) revalidatePath(`/b/${data.code}`);
}
async function boardOfField(fieldId: string) {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("custom_fields").select("board_id, type").eq("id", fieldId).maybeSingle();
  return data;
}
async function fieldOfOption(optionId: string) {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("custom_field_options").select("field_id").eq("id", optionId).maybeSingle();
  return data?.field_id ?? null;
}

// ================================================================ fields
export async function createField(boardId: string, name: string, type: FieldType): Promise<{ ok: true; field: CustomField } | { ok: false; error: string }> {
  await requireMe();
  const n = cleanFieldText(name);
  if (!isId(boardId) || !isFieldType(type)) return { ok: false, error: "Pick a field type." };
  if (!n || n.length > FIELD_NAME_MAX) return { ok: false, error: `A field name needs 1 to ${FIELD_NAME_MAX} characters.` };
  const supabase = await supabaseServer();
  const { data: last } = await supabase.from("custom_fields").select("position").eq("board_id", boardId)
    .order("position", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase.from("custom_fields")
    .insert({ board_id: boardId, name: n, type, position: (last?.position ?? -1) + 1, show_on_front: type === "dropdown" || type === "member" })
    .select("id, name, type, show_on_front, required").single();
  if (error || !data) return { ok: false, error: MANAGERS_ONLY };
  await refreshBoard(boardId);
  return { ok: true, field: { id: data.id, name: data.name, type: data.type as FieldType, showOnFront: data.show_on_front, required: data.required, options: [] } };
}

/** Rename, show on the front of cards, required. The type never changes. */
export async function updateField(fieldId: string, patch: { name?: string; showOnFront?: boolean; required?: boolean }): Promise<Result> {
  await requireMe();
  if (!isId(fieldId)) return { ok: false, error: "Unknown field." };
  const row: { name?: string; show_on_front?: boolean; required?: boolean } = {};
  if (patch.name !== undefined) {
    const n = cleanFieldText(patch.name);
    if (!n || n.length > FIELD_NAME_MAX) return { ok: false, error: `A field name needs 1 to ${FIELD_NAME_MAX} characters.` };
    row.name = n;
  }
  if (patch.showOnFront !== undefined) row.show_on_front = Boolean(patch.showOnFront);
  if (patch.required !== undefined) row.required = Boolean(patch.required);
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("custom_fields").update(row).eq("id", fieldId).select("board_id").maybeSingle();
  if (error || !data) return { ok: false, error: MANAGERS_ONLY };
  await refreshBoard(data.board_id);
  return { ok: true };
}

/** New order of all the board's fields (drag and drop in the manager). */
export async function reorderFields(boardId: string, ids: string[]): Promise<Result> {
  await requireMe();
  if (!isId(boardId) || !Array.isArray(ids) || ids.length > 200 || !ids.every(isId)) return { ok: false, error: "Unknown field." };
  const supabase = await supabaseServer();
  for (let i = 0; i < ids.length; i++) {
    const { data, error } = await supabase.from("custom_fields").update({ position: i }).eq("id", ids[i]).eq("board_id", boardId).select("id").maybeSingle();
    if (error || !data) return { ok: false, error: MANAGERS_ONLY };
  }
  await refreshBoard(boardId);
  return { ok: true };
}

/** How many cards have a value in this field (shown before deleting it). */
export async function fieldUsage(fieldId: string): Promise<number> {
  await requireMe();
  if (!isId(fieldId)) return 0;
  const supabase = await supabaseServer();
  const { count } = await supabase.from("card_field_values").select("card_id", { count: "exact", head: true }).eq("field_id", fieldId);
  return count ?? 0;
}

export async function deleteField(fieldId: string): Promise<Result> {
  await requireMe();
  if (!isId(fieldId)) return { ok: false, error: "Unknown field." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("custom_fields").delete().eq("id", fieldId).select("board_id");
  if (error || !data?.length) return { ok: false, error: MANAGERS_ONLY };
  await refreshBoard(data[0].board_id);
  return { ok: true };
}

export async function addSuggestedField(boardId: string, key: string): Promise<Result> {
  await requireMe();
  const s = SUGGESTED_FIELDS.find((x) => x.key === key);
  if (!isId(boardId) || !s) return { ok: false, error: "Unknown field." };
  const supabase = await supabaseServer();
  const made = await seedFields(supabase, boardId, [s]);
  if (!made) return { ok: false, error: MANAGERS_ONLY };
  await refreshBoard(boardId);
  return { ok: true };
}

/** For boards made before phase 4.7: add the default set (skips names the board already has). */
export async function addDefaultFields(boardId: string): Promise<Result> {
  await requireMe();
  if (!isId(boardId)) return { ok: false, error: "Unknown board." };
  const supabase = await supabaseServer();
  const { data: have } = await supabase.from("custom_fields").select("name").eq("board_id", boardId);
  const taken = new Set((have ?? []).map((f) => f.name.toLowerCase()));
  const todo = DEFAULT_FIELDS.filter((f) => !taken.has(f.name.toLowerCase()));
  if (!todo.length) return { ok: true };
  const made = await seedFields(supabase, boardId, todo);
  if (!made) return { ok: false, error: MANAGERS_ONLY };
  await refreshBoard(boardId);
  return { ok: true };
}

// ================================================================ dropdown options
export async function addOption(fieldId: string, name: string, color: LabelColor): Promise<{ ok: true; option: FieldOption } | { ok: false; error: string }> {
  await requireMe();
  const n = cleanFieldText(name);
  if (!isId(fieldId) || !isLabelColor(color)) return { ok: false, error: "Pick a colour." };
  if (!n || n.length > OPTION_NAME_MAX) return { ok: false, error: `An option needs 1 to ${OPTION_NAME_MAX} characters.` };
  const f = await boardOfField(fieldId);
  if (!f) return { ok: false, error: "That field no longer exists." };
  if (f.type !== "dropdown") return { ok: false, error: "Only dropdown fields have options." };
  const supabase = await supabaseServer();
  const { data: last } = await supabase.from("custom_field_options").select("position").eq("field_id", fieldId)
    .order("position", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase.from("custom_field_options")
    .insert({ field_id: fieldId, name: n, color, position: (last?.position ?? -1) + 1 }).select("id, name, color").single();
  if (error || !data) return { ok: false, error: say(error, MANAGERS_ONLY) };
  await refreshBoard(f.board_id);
  return { ok: true, option: { id: data.id, name: data.name, color: data.color as LabelColor } };
}

export async function updateOption(optionId: string, patch: { name?: string; color?: LabelColor }): Promise<Result> {
  await requireMe();
  if (!isId(optionId)) return { ok: false, error: "Unknown option." };
  const row: { name?: string; color?: LabelColor } = {};
  if (patch.name !== undefined) {
    const n = cleanFieldText(patch.name);
    if (!n || n.length > OPTION_NAME_MAX) return { ok: false, error: `An option needs 1 to ${OPTION_NAME_MAX} characters.` };
    row.name = n;
  }
  if (patch.color !== undefined) {
    if (!isLabelColor(patch.color)) return { ok: false, error: "Pick a colour." };
    row.color = patch.color;
  }
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("custom_field_options").update(row).eq("id", optionId).select("field_id").maybeSingle();
  if (error || !data) return { ok: false, error: MANAGERS_ONLY };
  const f = await boardOfField(data.field_id);
  if (f) await refreshBoard(f.board_id);
  return { ok: true };
}

export async function reorderOptions(fieldId: string, ids: string[]): Promise<Result> {
  await requireMe();
  if (!isId(fieldId) || !Array.isArray(ids) || ids.length > 100 || !ids.every(isId)) return { ok: false, error: "Unknown option." };
  const supabase = await supabaseServer();
  for (let i = 0; i < ids.length; i++) {
    const { data, error } = await supabase.from("custom_field_options").update({ position: i }).eq("id", ids[i]).eq("field_id", fieldId).select("id").maybeSingle();
    if (error || !data) return { ok: false, error: MANAGERS_ONLY };
  }
  const f = await boardOfField(fieldId);
  if (f) await refreshBoard(f.board_id);
  return { ok: true };
}

/** Removing an option clears it on the cards that had it. */
export async function deleteOption(optionId: string): Promise<Result> {
  await requireMe();
  if (!isId(optionId)) return { ok: false, error: "Unknown option." };
  const fieldId = await fieldOfOption(optionId);
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("custom_field_options").delete().eq("id", optionId).select("id");
  if (error || !data?.length) return { ok: false, error: MANAGERS_ONLY };
  const f = fieldId ? await boardOfField(fieldId) : null;
  if (f) await refreshBoard(f.board_id);
  return { ok: true };
}

// ================================================================ values on a card
/** Sets (or with null clears) one field on one card. Empty text clears it too. */
export async function setFieldValue(cardId: string, fieldId: string, input: ValueInput | null): Promise<Result> {
  await requireMe();
  if (!isId(cardId) || !isId(fieldId)) return { ok: false, error: "Unknown field." };
  const supabase = await supabaseServer();
  const { data: card } = await supabase.from("cards").select("board_id, boards(code)").eq("id", cardId).maybeSingle();
  const f = await boardOfField(fieldId);
  if (!card || !f || f.board_id !== card.board_id) return { ok: false, error: "That field is not on this board." };
  const code = (card.boards as { code: string } | null)?.code ?? "";

  const row = { value_text: null as string | null, value_number: null as number | null, value_date: null as string | null, value_bool: null as boolean | null, option_id: null as string | null, member_id: null as string | null };
  let clear = input === null;
  if (input) {
    if (input.type !== f.type) return { ok: false, error: "That value does not fit this field." };
    if (input.type === "text") {
      const t = cleanFieldText(String(input.text ?? ""));
      if (t.length > TEXT_VALUE_MAX) return { ok: false, error: `Up to ${TEXT_VALUE_MAX.toLocaleString("en-US")} characters.` };
      if (!t) clear = true; else row.value_text = t;
    } else if (input.type === "number") {
      const n = Number(input.number);
      if (!Number.isFinite(n) || Math.abs(n) >= NUMBER_MAX) return { ok: false, error: "Type a number." };
      row.value_number = n;
    } else if (input.type === "date") {
      const d = new Date(input.date);
      if (Number.isNaN(d.getTime())) return { ok: false, error: "That date is not valid." };
      row.value_date = d.toISOString();
    } else if (input.type === "checkbox") {
      if (!input.bool) clear = true; else row.value_bool = true; // unticked = no value
    } else if (input.type === "dropdown") {
      if (!isId(input.optionId)) return { ok: false, error: "Pick an option." };
      row.option_id = input.optionId;
    } else if (input.type === "member") {
      if (!isId(input.memberId)) return { ok: false, error: "Pick a person." };
      row.member_id = input.memberId;
    }
  }

  const { error } = clear
    ? await supabase.from("card_field_values").delete().eq("card_id", cardId).eq("field_id", fieldId)
    : await supabase.from("card_field_values").upsert({ card_id: cardId, field_id: fieldId, ...row }, { onConflict: "card_id,field_id" });
  if (error) return { ok: false, error: say(error, "Clients cannot change fields.") };
  if (code) revalidatePath(`/b/${code}`);
  return { ok: true };
}
