"use server";

// Phase 4.5A: board shell actions. Stars and visits are private per person
// (row-level security in 20261130180000_board_stars_visits.sql). Creating a
// board stays admin-only, the same rule as the admin panel.
import type { CrewCard } from "@/lib/crew";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/admin-tools";
import { requireMe } from "@/lib/auth";
import { currentWorkspace } from "@/lib/workspace";
import { isBgToken } from "@/lib/board-bg";
import { defaultListRows } from "@/lib/board-defaults";
import { DEFAULT_FIELDS, type FieldType } from "@/lib/custom-fields";
import { seedFields } from "@/lib/custom-fields-seed";
import { DEFAULT_LABELS, type LabelColor } from "@/lib/labels";
import { supabaseServer } from "@/lib/supabase/server";
import { findTemplate } from "@/lib/templates";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type SwitcherBoard = {
  id: string;
  name: string;
  code: string;
  background: string | null;
  client: string;
  starred: boolean;
  visitedAt: string | null;
};

/** Everything the "Switch boards" overlay needs, read when it opens. */
export async function loadSwitcher(): Promise<SwitcherBoard[]> {
  const me = await requireMe();
  const supabase = await supabaseServer();
  const [{ data: boards }, { data: stars }, { data: visits }] = await Promise.all([
    supabase.from("boards").select("id, name, code, background, client_name").is("archived_at", null).order("name"),
    supabase.from("board_stars").select("board_id").eq("user_id", me.id),
    supabase.from("board_visits").select("board_id, visited_at").eq("user_id", me.id),
  ]);
  const starred = new Set((stars ?? []).map((s) => s.board_id));
  const seen = new Map((visits ?? []).map((v) => [v.board_id, v.visited_at]));
  return (boards ?? []).map((b) => ({
    id: b.id,
    name: b.name,
    code: b.code,
    background: b.background,
    client: b.client_name,
    starred: starred.has(b.id),
    visitedAt: seen.get(b.id) ?? null,
  }));
}

/** Star or unstar a board for yourself. */
export async function toggleStar(boardId: string, star: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await requireMe();
  if (!UUID.test(boardId)) return { ok: false, error: "Unknown board." };
  const supabase = await supabaseServer();
  const { error } = star
    ? await supabase.from("board_stars").upsert({ user_id: me.id, board_id: boardId }, { onConflict: "user_id,board_id" })
    : await supabase.from("board_stars").delete().eq("user_id", me.id).eq("board_id", boardId);
  if (error) return { ok: false, error: "Could not change the star." };
  revalidatePath("/boards");
  return { ok: true };
}

/** Remember that you opened a board (for "Recent"). Called once when a board opens. */
export async function recordVisit(boardId: string): Promise<void> {
  const me = await requireMe();
  if (!UUID.test(boardId)) return;
  const supabase = await supabaseServer();
  await supabase
    .from("board_visits")
    .upsert({ user_id: me.id, board_id: boardId, visited_at: new Date().toISOString() }, { onConflict: "user_id,board_id" });
}

/** template: "pipeline" (the usual 7 lists), "empty", the id of a board marked as a template (phase 4.5B),
 *  or "tpl:<id>" for a gallery template (src/lib/templates.ts, 2026-12-16). */
export type NewBoard = { name: string; code: string; client: string; background: string | null; template: string };

/** "Create board" panel. Admins only (as in the admin panel). */
export async function createBoardFromPanel(input: NewBoard): Promise<{ ok: true; code: string } | { ok: false; error: string; field?: "name" | "code" }> {
  // Every invited person may create boards (owner, 2026-12-17). Admins insert
  // directly as before; members go through create_own_board, which also makes
  // them the board's manager so they can set it up and share it.
  const me = await requireMe();
  const name = String(input.name ?? "").replace(/\s+/g, " ").trim();
  const code = String(input.code ?? "").trim().toUpperCase();
  const client = String(input.client ?? "").trim();
  if (name.length < 1 || name.length > 80) return { ok: false, error: "Board title is required (up to 80 characters).", field: "name" };
  if (!/^[A-Z][A-Z0-9]{1,5}$/.test(code)) return { ok: false, error: "Code: 2 to 6 letters or digits, starting with a letter (it starts every card number, like TFV-042).", field: "code" };
  if (client.length > 120) return { ok: false, error: "Client name is too long." };
  if (input.background !== null && !isBgToken(input.background)) return { ok: false, error: "That background is not available." };
  const gallery = input.template.startsWith("tpl:") ? findTemplate(input.template.slice(4)) : undefined;
  if (input.template.startsWith("tpl:") && !gallery) return { ok: false, error: "That template is not available." };
  const background = input.background ?? gallery?.cover ?? null;

  const supabase = await supabaseServer();
  // the board goes into the workspace you are in (2026-12-17)
  const { current: ws } = await currentWorkspace(me.id);
  if (!ws) return { ok: false, error: "Create a workspace first: use the workspace menu at the top of the sidebar." };
  const { data, error } = me.isOwner
    ? await supabase.from("boards").insert({ name, code, client_name: client, background, created_by: me.id, workspace_id: ws.id }).select("id").single()
    : await supabase.rpc("create_own_board", { p_name: name, p_code: code, p_client: client, p_background: background as string, p_workspace: ws.id })
        .then(({ data: id, error: e }) => ({ data: id ? { id: id as string } : null, error: e }));
  if (error || !data) {
    return error?.code === "23505"
      ? { ok: false, error: `The code ${code} is already used by another board.`, field: "code" }
      : { ok: false, error: "Could not create the board." };
  }
  if (input.template === "pipeline") {
    await supabase.from("lists").insert(defaultListRows(data.id));
  } else if (gallery) {
    await supabase.from("lists").insert(gallery.lists.map(([n, kind], i) => ({ board_id: data.id, name: n, kind: kind ?? "normal", position: (i + 1) * 1024 })));
  } else if (UUID.test(input.template)) {
    // Start from a template board: copy its lists (with Ready/Done flags) and labels; never cards or files.
    const [{ data: tl }, { data: tlab }] = await Promise.all([
      supabase.from("lists").select("name, kind, position").eq("board_id", input.template).is("archived_at", null).order("position"),
      supabase.from("board_labels").select("name, color, position").eq("board_id", input.template).order("position"),
    ]);
    if (tl?.length) await supabase.from("lists").insert(tl.map((l) => ({ board_id: data.id, name: l.name, kind: l.kind, position: l.position })));
    if (tlab?.length) await supabase.from("board_labels").insert(tlab.map((l) => ({ board_id: data.id, name: l.name, color: l.color, position: l.position })));
  }
  if (!UUID.test(input.template)) {
    // Phase 4.7A: boards not copied from a template start with the default label set.
    await supabase.from("board_labels").insert(DEFAULT_LABELS.map((l, i) => ({ board_id: data.id, name: l.name, color: l.color, position: i })));
    // Phase 4.7B: and with the default custom fields.
    await seedFields(supabase, data.id, DEFAULT_FIELDS);
  } else {
    // Phase 4.7B: a template's custom fields (and dropdown options) come along; never values.
    const { data: tf } = await supabase.from("custom_fields").select("name, type, show_on_front, position, custom_field_options(name, color, position)")
      .eq("board_id", input.template).order("position");
    if (tf?.length) {
      await seedFields(supabase, data.id, tf.map((f) => ({
        name: f.name, type: f.type as FieldType, showOnFront: f.show_on_front,
        options: [...(f.custom_field_options ?? [])].sort((a, b) => a.position - b.position).map((o) => ({ name: o.name, color: o.color as LabelColor })),
      })));
    }
  }
  await supabase.from("board_visits").upsert({ user_id: me.id, board_id: data.id }, { onConflict: "user_id,board_id" });
  await audit(me, "board.create", `${code} · ${name}`, { template: input.template });
  revalidatePath("/boards");
  revalidatePath("/admin", "layout");
  return { ok: true, code };
}

/** A teammate's crew profile. The database decides what comes back: nothing for strangers, the phone only when shared. */
export async function loadCrewCard(userId: string): Promise<CrewCard | null> {
  await requireMe();
  if (typeof userId !== "string" || !/^[0-9a-f-]{36}$/.test(userId)) return null;
  const supabase = await supabaseServer();
  const [{ data: d }, { data: c }] = await Promise.all([
    supabase.from("profile_details").select("job, skills, about, hours").eq("user_id", userId).maybeSingle(),
    supabase.from("profile_contacts").select("phone").eq("user_id", userId).maybeSingle(),
  ]);
  return d || c ? { job: d?.job ?? "", skills: d?.skills ?? [], about: d?.about ?? "", hours: d?.hours ?? "", phone: c?.phone ?? "" } : null;
}
