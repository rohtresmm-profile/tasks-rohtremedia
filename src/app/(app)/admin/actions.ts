"use server";

// Owner-only actions. Each one re-checks the owner on the server; the
// database rules (phase-2 migration) check again for board and member writes.
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";
import { INVITE_DAYS, hashCode, newInviteCode } from "@/lib/invite";

type Role = Database["public"]["Enums"]["member_role"];
const ROLES: Role[] = ["manager", "editor", "client"];

const back = (key: "error" | "ok", msg: string) => redirect(`/admin?${key}=${encodeURIComponent(msg)}`);
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/**
 * Invites a person: puts the email on the login allowlist with a one-time
 * code (only its hash is stored) that is valid for INVITE_DAYS days.
 * The code is shown once to the owner through a short-lived cookie, never
 * in the URL. The person then signs up at /signup with email + code.
 */
export async function invitePerson(formData: FormData) {
  await requireOwner();
  const name = text(formData, "name");
  const email = text(formData, "email").toLowerCase();
  if (name.length < 1 || name.length > 80) back("error", "Name must be 1 to 80 characters.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) back("error", "That email does not look right.");

  const admin = supabaseAdmin();
  const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
  if (existing) back("error", `${email} already has a login.`);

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
  if (error) back("error", `Could not create the invite: ${error.message}`);

  (await cookies()).set("invite_once", JSON.stringify({ email, name, code }), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/admin",
    maxAge: 300,
  });
  revalidatePath("/admin");
  redirect("/admin#invite");
}

/** Cancels an invite that has not been used yet. */
export async function cancelInvite(formData: FormData) {
  await requireOwner();
  const email = text(formData, "email").toLowerCase();
  const admin = supabaseAdmin();
  const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
  if (existing) back("error", "That invite was already used; remove the person's boards instead.");
  const { error } = await admin.from("login_allowlist").delete().eq("email", email).is("claimed_at", null);
  if (error) back("error", `Could not cancel the invite: ${error.message}`);
  (await cookies()).delete({ name: "invite_once", path: "/admin" });
  revalidatePath("/admin");
  back("ok", `Invite for ${email} cancelled.`);
}

export async function createBoard(formData: FormData) {
  const me = await requireOwner();
  const name = text(formData, "name");
  const code = text(formData, "code").toUpperCase();
  const client_name = text(formData, "client_name");
  if (name.length < 1 || name.length > 80) back("error", "Board name must be 1 to 80 characters.");
  if (!/^[A-Z][A-Z0-9]{1,5}$/.test(code)) back("error", "Code: 2 to 6 letters or digits, starting with a letter (for example TFV).");

  const supabase = await supabaseServer();
  const { error } = await supabase.from("boards").insert({ name, code, client_name, created_by: me.id });
  if (error) back("error", error.code === "23505" ? `The code ${code} is already used.` : `Could not create the board: ${error.message}`);
  revalidatePath("/admin");
  back("ok", `Board ${code} (${name}) created.`);
}

export async function addMember(formData: FormData) {
  await requireOwner();
  const board_id = text(formData, "board_id");
  const user_id = text(formData, "user_id");
  const role = text(formData, "role") as Role;
  if (!board_id || !user_id || !ROLES.includes(role)) back("error", "Pick a person and a role.");

  const supabase = await supabaseServer();
  const { error } = await supabase
    .from("board_members")
    .upsert({ board_id, user_id, role }, { onConflict: "board_id,user_id" });
  if (error) back("error", `Could not add the member: ${error.message}`);
  revalidatePath("/admin");
  back("ok", "Member saved.");
}

export async function removeMember(formData: FormData) {
  await requireOwner();
  const board_id = text(formData, "board_id");
  const user_id = text(formData, "user_id");
  const supabase = await supabaseServer();
  const { error } = await supabase.from("board_members").delete().eq("board_id", board_id).eq("user_id", user_id);
  if (error) back("error", `Could not remove the member: ${error.message}`);
  revalidatePath("/admin");
  back("ok", "Member removed.");
}
