import "server-only";

// What happens once an invited person has a login, with a password (/signup)
// or with Google (/auth/callback).
import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Puts a new login on the boards an admin chose in a board's Share window for this email. */
export async function joinInvitedBoards(email: string, userId: string | undefined) {
  const admin = supabaseAdmin();
  const { data: waiting } = await admin.from("board_invites").select("board_id, role").eq("email", email);
  if (userId && waiting?.length) {
    await admin.from("board_members").upsert(
      waiting.map((p) => ({ board_id: p.board_id, user_id: userId, role: p.role })),
      { onConflict: "board_id,user_id" },
    );
  }
  await admin.from("board_invites").delete().eq("email", email);
}

/**
 * Called after every Google sign-in. The database already refuses an email
 * nobody invited, and Google proves the person owns the email, so an open
 * invite needs no code. Returns a message when this login may not be used.
 */
export async function acceptGoogleLogin(user: User): Promise<string | null> {
  const email = (user.email ?? "").toLowerCase();
  if (!email) return "Google did not share an email address. Try another account.";
  const admin = supabaseAdmin();
  const { data: invite, error } = await admin.from("login_allowlist")
    .select("invited_name, invite_code_hash, invite_expires_at, claimed_at").eq("email", email).maybeSingle();
  if (error) return "Could not check your invite. Try again in a moment.";
  // No open invite: a login that already exists, and Google is one more way in.
  if (!invite?.invite_code_hash || invite.claimed_at) return null;

  if (!invite.invite_expires_at || new Date(invite.invite_expires_at).getTime() <= Date.now()) {
    // The login was made a second ago by this very sign-in and was never used: take it back,
    // so the email can be invited again.
    if (user.identities?.length && user.identities.every((i) => i.provider === "google")) await admin.auth.admin.deleteUser(user.id);
    return "Your invite has expired. Ask the owner for a new one.";
  }

  const { data: claimed } = await admin.from("login_allowlist")
    .update({ claimed_at: new Date().toISOString(), invite_code_hash: null })
    .eq("email", email).is("claimed_at", null).select("email");
  if (claimed?.length) {
    if (invite.invited_name) await admin.from("profiles").update({ name: invite.invited_name }).eq("id", user.id).eq("name", "");
    await joinInvitedBoards(email, user.id);
  }
  return null;
}
