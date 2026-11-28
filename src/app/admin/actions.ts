"use server";

// Owner-only actions. Each one re-checks the owner on the server; the
// database rules (phase-2 migration) check again for board and member writes.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

type Role = Database["public"]["Enums"]["member_role"];
const ROLES: Role[] = ["manager", "editor", "client"];

const back = (key: "error" | "ok", msg: string) => redirect(`/admin?${key}=${encodeURIComponent(msg)}`);
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Creates a login (email + first password). Uses the secret key, server only. */
export async function createLogin(formData: FormData) {
  await requireOwner();
  const name = text(formData, "name");
  const email = text(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (name.length < 1 || name.length > 80) back("error", "Name must be 1 to 80 characters.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) back("error", "That email does not look right.");
  if (password.length < 12) back("error", "The first password must have at least 12 characters.");

  let message = "";
  try {
    const admin = supabaseAdmin();
    // Invite-only: the database refuses any login whose email is not on the
    // allowlist (migration 20261128140000_invite_only.sql).
    const { error: listError } = await admin.from("login_allowlist").upsert({ email }, { onConflict: "email" });
    if (listError) throw new Error(`Could not allow this email: ${listError.message}`);
    const { error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // the owner vouches for the address; no confirmation email is sent
      user_metadata: { name },
    });
    if (error) message = `Could not create the login: ${error.message}`;
  } catch (e) {
    message = e instanceof Error ? e.message : "Could not create the login.";
  }
  if (message) back("error", message);
  revalidatePath("/admin");
  back("ok", `Login created for ${email}. Give them the password privately; they can change it on their Account page.`);
}

export async function createBoard(formData: FormData) {
  const me = await requireOwner();
  const name = text(formData, "name");
  const code = text(formData, "code").toUpperCase();
  const client_name = text(formData, "client_name");
  if (name.length < 1 || name.length > 80) back("error", "Board name must be 1 to 80 characters.");
  if (!/^[A-Z][A-Z0-9]{1,5}$/.test(code)) back("error", "Code: 2 to 6 letters or digits, starting with a letter (for example TFT).");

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
