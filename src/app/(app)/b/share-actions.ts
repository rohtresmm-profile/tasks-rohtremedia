"use server";

// Share dialog actions (Trello-style "Share board"). Membership and link
// changes run as the signed-in person, so the database rules decide:
// managers can add editors and clients; admins can add anyone. Inviting a
// brand-new email is admin-only because it creates a login invite.
import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit } from "@/lib/admin-tools";
import { requireAdmin, requireMe } from "@/lib/auth";
import type { Database } from "@/lib/database.types";
import { INVITE_DAYS, hashCode, newInviteCode } from "@/lib/invite";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";

type Role = Database["public"]["Enums"]["member_role"];
type Result = { ok: true } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ROLES: Role[] = ["manager", "editor", "client"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

function denied(e: { code?: string; message?: string } | null, fallback: string): string {
  if (e?.code === "42501" || e?.code === "P0002") return e.message ?? fallback;
  return fallback;
}

async function refresh(boardId: string) {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("boards").select("code").eq("id", boardId).maybeSingle();
  if (data) revalidatePath(`/b/${data.code}`);
  revalidatePath("/admin", "layout");
}

async function log(boardId: string, action: string, data: Record<string, string>) {
  const me = await requireMe();
  const supabase = await supabaseServer();
  await supabase.from("activity").insert({ board_id: boardId, actor_id: me.id, action, data });
}

// ---------------------------------------------------------------- members
export async function shareSetMember(boardId: string, userId: string, role: Role): Promise<Result> {
  await requireMe();
  if (!UUID.test(boardId) || !UUID.test(userId) || !ROLES.includes(role)) return { ok: false, error: "Pick a person and a role." };
  const supabase = await supabaseServer();
  const { error } = await supabase.from("board_members").upsert({ board_id: boardId, user_id: userId, role }, { onConflict: "board_id,user_id" });
  if (error) return { ok: false, error: denied(error, role === "manager" ? "Only an admin can make someone a manager." : "You cannot change people on this board.") };
  await log(boardId, "board.member_set", { role });
  await refresh(boardId);
  return { ok: true };
}

export async function shareRemoveMember(boardId: string, userId: string): Promise<Result> {
  await requireMe();
  if (!UUID.test(boardId) || !UUID.test(userId)) return { ok: false, error: "Unknown person." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("board_members").delete().eq("board_id", boardId).eq("user_id", userId).select("user_id");
  if (error || !data?.length) return { ok: false, error: denied(error, "You cannot remove this person.") };
  await log(boardId, "board.member_remove", {});
  await refresh(boardId);
  return { ok: true };
}

/**
 * Admin only: invite someone who has no login yet. Creates the usual one-time
 * invite code (shown once in the dialog) and remembers the board, so the
 * person is added to it as soon as they sign up.
 */
export async function shareInviteEmail(boardId: string, emailRaw: string, nameRaw: string, role: Role): Promise<{ ok: true; code: string; email: string } | { ok: false; error: string }> {
  const me = await requireAdmin();
  const email = emailRaw.trim().toLowerCase();
  const name = (nameRaw.trim() || email.split("@")[0]).slice(0, 80);
  if (!UUID.test(boardId) || !ROLES.includes(role)) return { ok: false, error: "Pick a role." };
  if (!EMAIL_RE.test(email)) return { ok: false, error: "That email does not look right." };
  const admin = supabaseAdmin();
  const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
  if (existing) {
    const r = await shareSetMember(boardId, existing.id, role);
    return r.ok ? { ok: false, error: `${email} already has a login and was added to the board.` } : r;
  }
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
  if (error) return { ok: false, error: `Could not create the invite: ${error.message}` };
  await admin.from("board_invites").upsert({ email, board_id: boardId, role, invited_by: me.id }, { onConflict: "email,board_id" });
  const { data: b } = await admin.from("boards").select("code").eq("id", boardId).maybeSingle();
  await audit(me, "invite.create", `${name} (${email})`, { board: b?.code ?? boardId, role });
  revalidatePath("/admin", "layout");
  return { ok: true, code, email };
}

// ---------------------------------------------------------------- invite link
export async function createBoardLink(boardId: string, role: Role): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const me = await requireMe();
  if (!UUID.test(boardId) || !["editor", "client"].includes(role)) return { ok: false, error: "Links can add editors or clients." };
  let token = "";
  for (let i = 0; i < 32; i++) token += TOKEN_CHARS[randomInt(TOKEN_CHARS.length)];
  const supabase = await supabaseServer();
  const { error } = await supabase.from("board_links").upsert({ board_id: boardId, token, role, created_by: me.id }, { onConflict: "board_id" });
  if (error) return { ok: false, error: denied(error, "Only managers can create the board link.") };
  await log(boardId, "board.link_create", { role });
  await refresh(boardId);
  return { ok: true, token };
}

export async function setBoardLinkRole(boardId: string, role: Role): Promise<Result> {
  await requireMe();
  if (!UUID.test(boardId) || !["editor", "client"].includes(role)) return { ok: false, error: "Links can add editors or clients." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("board_links").update({ role }).eq("board_id", boardId).select("board_id");
  if (error || !data?.length) return { ok: false, error: denied(error, "Only managers can change the board link.") };
  await refresh(boardId);
  return { ok: true };
}

export async function deleteBoardLink(boardId: string): Promise<Result> {
  await requireMe();
  if (!UUID.test(boardId)) return { ok: false, error: "Unknown board." };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("board_links").delete().eq("board_id", boardId).select("board_id");
  if (error || !data?.length) return { ok: false, error: denied(error, "Only managers can delete the board link.") };
  await log(boardId, "board.link_delete", {});
  await refresh(boardId);
  return { ok: true };
}

/** "Join board" button on /invite/b/<token>/… */
export async function joinBoardByLink(formData: FormData) {
  await requireMe();
  const token = String(formData.get("token") ?? "");
  if (!/^[A-Za-z0-9]{32}$/.test(token)) redirect("/boards?error=" + encodeURIComponent("That invite link is not valid."));
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("join_board_by_link", { p_token: token });
  if (error || !data) redirect("/boards?error=" + encodeURIComponent(denied(error, "Could not join the board.")));
  revalidatePath("/boards");
  redirect(`/b/${data}`);
}
