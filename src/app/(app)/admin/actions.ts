"use server";

// Admin panel actions. Every action:
//  1. re-checks on the server that the caller is an admin (requireAdmin),
//  2. applies its own safety rules (you cannot suspend, demote or delete
//     yourself; the last active admin cannot be removed),
//  3. writes a line to the admin audit log,
//  4. sends the admin back with ?ok= or ?error=.
// Board and membership writes use the caller's own session, so the database
// rules check them again. Login changes (password, email, suspension,
// deletion) need the secret key (supabaseAdmin).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, newTempPassword, safeAdminPath, showOnce } from "@/lib/admin-tools";
import { requireAdmin, type Me } from "@/lib/auth";
import type { Database } from "@/lib/database.types";
import { defaultListRows } from "@/lib/board-defaults";
import { INVITE_DAYS, hashCode, newInviteCode } from "@/lib/invite";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { currentWorkspace } from "@/lib/workspace";

type Role = Database["public"]["Enums"]["member_role"];
const ROLES: Role[] = ["manager", "editor", "client"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BAN_FOREVER = "876000h"; // about 100 years; "none" lifts it

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
function go(path: string, key: "ok" | "error", msg: string): never {
  const [base, hash] = path.split("#");
  redirect(`${base}?${key}=${encodeURIComponent(msg)}${hash ? `#${hash}` : ""}`);
}

type Person = { id: string; email: string; name: string; is_owner: boolean; suspended_at: string | null };
async function loadPerson(id: string): Promise<Person | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data } = await supabaseAdmin().from("profiles").select("id, email, name, is_owner, suspended_at").eq("id", id).maybeSingle();
  return data;
}
async function activeAdminCount(): Promise<number> {
  const { count } = await supabaseAdmin().from("profiles").select("id", { count: "exact", head: true }).eq("is_owner", true).is("suspended_at", null);
  return count ?? 0;
}
const label = (p: { name: string; email: string }) => (p.name ? `${p.name} (${p.email})` : p.email);
function refresh() {
  revalidatePath("/admin", "layout");
  revalidatePath("/boards");
}

// ================================================================ invites
export async function invitePerson(formData: FormData) {
  const me = await requireAdmin();
  const back = safeAdminPath(text(formData, "back"), "/admin/invites");
  const name = text(formData, "name");
  const email = text(formData, "email").toLowerCase();
  if (name.length < 1 || name.length > 80) go(back, "error", "Name must be 1 to 80 characters.");
  if (!EMAIL_RE.test(email)) go(back, "error", "That email does not look right.");
  await issueInvite(me, email, name, back, "invite.create");
}

export async function resendInvite(formData: FormData) {
  const me = await requireAdmin();
  const email = text(formData, "email").toLowerCase();
  const { data: row } = await supabaseAdmin().from("login_allowlist").select("invited_name, claimed_at").eq("email", email).maybeSingle();
  if (!row || row.claimed_at) go("/admin/invites", "error", "That invite no longer exists.");
  await issueInvite(me, email, row!.invited_name || email, "/admin/invites", "invite.renew");
}

async function issueInvite(me: Me, email: string, name: string, back: string, action: string) {
  const admin = supabaseAdmin();
  const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
  if (existing) go(back, "error", `${email} already has a login.`);
  const code = newInviteCode();
  const { error } = await admin.from("login_allowlist").upsert(
    {
      email,
      invited_name: name,
      invite_code_hash: hashCode(code),
      invite_expires_at: new Date(Date.now() + INVITE_DAYS * 86_400_000).toISOString(),
      failed_attempts: 0,
      claimed_at: null,
    },
    { onConflict: "email" },
  );
  if (error) go(back, "error", `Could not create the invite: ${error.message}`);
  await audit(me, action, `${name} (${email})`, { valid_days: INVITE_DAYS });
  await showOnce({ kind: "invite", who: name, email, value: code });
  refresh();
  redirect(back.split("#")[0]);
}

export async function cancelInvite(formData: FormData) {
  const me = await requireAdmin();
  const email = text(formData, "email").toLowerCase();
  const admin = supabaseAdmin();
  const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
  if (existing) go("/admin/invites", "error", "That invite was already used.");
  const { error } = await admin.from("login_allowlist").delete().eq("email", email).is("claimed_at", null);
  if (error) go("/admin/invites", "error", `Could not cancel the invite: ${error.message}`);
  await admin.from("board_invites").delete().eq("email", email);
  await audit(me, "invite.cancel", email);
  refresh();
  go("/admin/invites", "ok", `Invite for ${email} cancelled.`);
}

// ================================================================ people
export async function updatePerson(formData: FormData) {
  const me = await requireAdmin();
  const id = text(formData, "user_id");
  const back = `/admin/users/${id}`;
  const person = await loadPerson(id);
  if (!person) go("/admin/users", "error", "That person no longer exists.");
  const name = text(formData, "name");
  const email = text(formData, "email").toLowerCase();
  if (name.length < 1 || name.length > 80) go(back, "error", "Name must be 1 to 80 characters.");
  if (!EMAIL_RE.test(email)) go(back, "error", "That email does not look right.");

  const admin = supabaseAdmin();
  const changes: Record<string, string> = {};
  if (email !== person!.email) {
    const { data: taken } = await admin.from("profiles").select("id").eq("email", email).neq("id", id).maybeSingle();
    if (taken) go(back, "error", `${email} is already used by another login.`);
    await admin.from("login_allowlist").upsert({ email }, { onConflict: "email" });
    const { error } = await admin.auth.admin.updateUserById(id, { email, email_confirm: true });
    if (error) go(back, "error", `Could not change the email: ${error.message}`);
    changes.email = `${person!.email} → ${email}`;
  }
  if (name !== person!.name) changes.name = `${person!.name || "(none)"} → ${name}`;
  if (Object.keys(changes).length === 0) go(back, "ok", "Nothing changed.");

  const { error } = await admin.from("profiles").update({ name, email }).eq("id", id);
  if (error) go(back, "error", `Could not save: ${error.message}`);
  await audit(me, "user.update", label({ name, email }), changes);
  refresh();
  go(back, "ok", "Saved.");
}

export async function setTempPassword(formData: FormData) {
  const me = await requireAdmin();
  const id = text(formData, "user_id");
  const back = `/admin/users/${id}`;
  const person = await loadPerson(id);
  if (!person) go("/admin/users", "error", "That person no longer exists.");
  const password = newTempPassword();
  const { error } = await supabaseAdmin().auth.admin.updateUserById(id, { password });
  if (error) go(back, "error", `Could not set a new password: ${error.message}`);
  await audit(me, "user.password_reset", label(person!)); // the password itself is never logged
  await showOnce({ kind: "password", who: person!.name || person!.email, email: person!.email, value: password });
  refresh();
  redirect(back);
}

export async function suspendPerson(formData: FormData) {
  const me = await requireAdmin();
  const id = text(formData, "user_id");
  const back = `/admin/users/${id}`;
  const person = await loadPerson(id);
  if (!person) go("/admin/users", "error", "That person no longer exists.");
  if (id === me.id) go(back, "error", "You cannot suspend yourself.");
  if (person!.is_owner) go(back, "error", "Remove admin rights first, then suspend.");
  const { error } = await supabaseAdmin().auth.admin.updateUserById(id, { ban_duration: BAN_FOREVER });
  if (error) go(back, "error", `Could not suspend: ${error.message}`);
  await supabaseAdmin().from("profiles").update({ suspended_at: new Date().toISOString() }).eq("id", id);
  await audit(me, "user.suspend", label(person!));
  refresh();
  go(back, "ok", "Suspended. They cannot sign in or see any board until you reactivate them.");
}

export async function reactivatePerson(formData: FormData) {
  const me = await requireAdmin();
  const id = text(formData, "user_id");
  const back = `/admin/users/${id}`;
  const person = await loadPerson(id);
  if (!person) go("/admin/users", "error", "That person no longer exists.");
  const { error } = await supabaseAdmin().auth.admin.updateUserById(id, { ban_duration: "none" });
  if (error) go(back, "error", `Could not reactivate: ${error.message}`);
  await supabaseAdmin().from("profiles").update({ suspended_at: null }).eq("id", id);
  await audit(me, "user.reactivate", label(person!));
  refresh();
  go(back, "ok", "Reactivated. They can sign in again.");
}

export async function setAdmin(formData: FormData) {
  const me = await requireAdmin();
  const id = text(formData, "user_id");
  const makeAdmin = text(formData, "admin") === "1";
  const back = `/admin/users/${id}`;
  const person = await loadPerson(id);
  if (!person) go("/admin/users", "error", "That person no longer exists.");
  if (id === me.id) go(back, "error", "You cannot change your own admin rights.");
  if (makeAdmin && person!.suspended_at) go(back, "error", "Reactivate them first.");
  if (!makeAdmin && person!.is_owner && (await activeAdminCount()) <= 1) go(back, "error", "There must always be at least one admin.");
  const { error } = await supabaseAdmin().from("profiles").update({ is_owner: makeAdmin }).eq("id", id);
  if (error) go(back, "error", `Could not change admin rights: ${error.message}`);
  await audit(me, makeAdmin ? "user.make_admin" : "user.remove_admin", label(person!));
  refresh();
  go(back, "ok", makeAdmin ? "They are now an admin." : "Admin rights removed.");
}

/** Feature access per person (2026-12-17): AI writing and AI dubbing are off
 *  until an admin switches them on here. Admins always have every feature. */
export async function setFeatureAccess(formData: FormData) {
  const me = await requireAdmin();
  const id = text(formData, "user_id");
  const feature = text(formData, "feature");
  const on = text(formData, "on") === "1";
  const back = `/admin/users/${id}`;
  const column = feature === "ai" ? "ai_access" : feature === "dub" ? "dub_access" : null;
  if (!column) go(back, "error", "Unknown feature.");
  const person = await loadPerson(id);
  if (!person) go("/admin/users", "error", "That person no longer exists.");
  const { error } = await supabaseAdmin().from("profiles").update(column === "ai_access" ? { ai_access: on } : { dub_access: on }).eq("id", id);
  if (error) go(back, "error", `Could not change the feature: ${error.message}`);
  const what = feature === "ai" ? "AI writing" : "AI dubbing";
  await audit(me, on ? `user.${feature}_on` : `user.${feature}_off`, label(person!));
  refresh();
  go(back, "ok", `${what} ${on ? "switched on" : "switched off"} for them.`);
}

export async function deletePerson(formData: FormData) {
  const me = await requireAdmin();
  const id = text(formData, "user_id");
  const back = `/admin/users/${id}`;
  const person = await loadPerson(id);
  if (!person) go("/admin/users", "error", "That person no longer exists.");
  if (id === me.id) go(back, "error", "You cannot delete yourself.");
  if (person!.is_owner) go(back, "error", "Remove admin rights first, then delete.");
  if (text(formData, "confirm").toLowerCase() !== person!.email) go(back, "error", "Type their email exactly to confirm the deletion.");
  const admin = supabaseAdmin();
  // Deleting the login removes the profile and board memberships (on delete
  // cascade). Cards and files they made stay; their author becomes empty.
  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) go(back, "error", `Could not delete: ${error.message}`);
  await admin.from("login_allowlist").delete().eq("email", person!.email);
  await audit(me, "user.delete", label(person!));
  refresh();
  go("/admin/users", "ok", `${person!.email} was deleted.`);
}

// ================================================================ board access
export async function addMember(formData: FormData) {
  const me = await requireAdmin();
  const back = safeAdminPath(text(formData, "back"));
  const board_id = text(formData, "board_id");
  const user_id = text(formData, "user_id");
  const role = text(formData, "role") as Role;
  if (!board_id || !user_id || !ROLES.includes(role)) go(back, "error", "Pick a board, a person and a role.");
  const supabase = await supabaseServer();
  const { error } = await supabase.from("board_members").upsert({ board_id, user_id, role }, { onConflict: "board_id,user_id" });
  if (error) go(back, "error", `Could not save the member: ${error.message}`);
  const [{ data: b }, person] = await Promise.all([
    supabase.from("boards").select("code").eq("id", board_id).maybeSingle(),
    loadPerson(user_id),
  ]);
  await audit(me, "board.member_set", person ? label(person) : user_id, { board: b?.code ?? board_id, role });
  refresh();
  go(back, "ok", "Access saved.");
}

export async function removeMember(formData: FormData) {
  const me = await requireAdmin();
  const back = safeAdminPath(text(formData, "back"));
  const board_id = text(formData, "board_id");
  const user_id = text(formData, "user_id");
  const supabase = await supabaseServer();
  const { error } = await supabase.from("board_members").delete().eq("board_id", board_id).eq("user_id", user_id);
  if (error) go(back, "error", `Could not remove: ${error.message}`);
  const [{ data: b }, person] = await Promise.all([
    supabase.from("boards").select("code").eq("id", board_id).maybeSingle(),
    loadPerson(user_id),
  ]);
  await audit(me, "board.member_remove", person ? label(person) : user_id, { board: b?.code ?? board_id });
  refresh();
  go(back, "ok", "Removed from the board.");
}

// ================================================================ boards
export async function createBoard(formData: FormData) {
  const me = await requireAdmin();
  const back = "/admin/boards";
  const name = text(formData, "name");
  const code = text(formData, "code").toUpperCase();
  const client_name = text(formData, "client_name");
  if (name.length < 1 || name.length > 80) go(back, "error", "Board name must be 1 to 80 characters.");
  if (!/^[A-Z][A-Z0-9]{1,5}$/.test(code)) go(back, "error", "Code: 2 to 6 letters or digits, starting with a letter (for example TFV).");
  const supabase = await supabaseServer();
  // Admin > Boards creates in the workspace the admin is in (no built-in company workspace since 2026-12-19)
  const { current: ws } = await currentWorkspace(me.id);
  if (!ws) go(back, "error", "Create a workspace first: use the workspace menu at the top of the sidebar.");
  const { data, error } = await supabase.from("boards").insert({ name, code, client_name, created_by: me.id, workspace_id: ws!.id }).select("id").single();
  if (error) go(back, "error", error.code === "23505" ? `The code ${code} is already used.` : `Could not create the board: ${error.message}`);
  // Every new board starts with the usual video pipeline (Ideas ... Published).
  await supabase.from("lists").insert(defaultListRows(data!.id));
  await audit(me, "board.create", `${code} · ${name}`);
  refresh();
  go(`/admin/boards/${data!.id}`, "ok", `Board ${code} created with the usual lists. Add the people who work on it.`);
}

export async function updateBoard(formData: FormData) {
  const me = await requireAdmin();
  const id = text(formData, "board_id");
  const back = `/admin/boards/${id}`;
  const name = text(formData, "name");
  const client_name = text(formData, "client_name");
  if (name.length < 1 || name.length > 80) go(back, "error", "Board name must be 1 to 80 characters.");
  if (client_name.length > 120) go(back, "error", "Client name is too long.");
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("boards").update({ name, client_name }).eq("id", id).select("code").maybeSingle();
  if (error || !data) go(back, "error", `Could not save the board${error ? `: ${error.message}` : "."}`);
  await audit(me, "board.update", `${data!.code} · ${name}`);
  refresh();
  go(back, "ok", "Board saved.");
}

export async function setBoardArchived(formData: FormData) {
  const me = await requireAdmin();
  const id = text(formData, "board_id");
  const archive = text(formData, "archive") === "1";
  const back = `/admin/boards/${id}`;
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from("boards")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", id)
    .select("code, name")
    .maybeSingle();
  if (error || !data) go(back, "error", `Could not change the board${error ? `: ${error.message}` : "."}`);
  await audit(me, archive ? "board.archive" : "board.restore", `${data!.code} · ${data!.name}`);
  refresh();
  go(back, "ok", archive ? "Board archived. It is hidden from everyone's board list." : "Board restored.");
}
