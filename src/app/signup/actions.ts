"use server";

// Sign-up with an invite code. Everything runs on the server with the secret
// key: the allowlist table has no API access at all.
import { redirect } from "next/navigation";
import { MAX_ATTEMPTS, hashCode, normalizeCode, sameHash } from "@/lib/invite";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";

// One message for every invite problem: never reveal which emails are invited.
const NO_MATCH = "That code does not match this email, or the invite has expired. Ask the owner for a new code.";

export async function signUp(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const code = normalizeCode(String(formData.get("code") ?? ""));
  const name = String(formData.get("name") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const repeat = String(formData.get("repeat") ?? "");
  const back = (msg: string) =>
    redirect(`/signup?error=${encodeURIComponent(msg)}&email=${encodeURIComponent(email)}`);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) back("Enter the email your invite was sent for.");
  if (code.length !== 12) back("The invite code has 12 letters and digits, like ABCD-EFGH-JKMN.");
  if (name.length < 1 || name.length > 80) back("Your name must be 1 to 80 characters.");
  if (password.length < 12) back("Use a password of at least 12 characters.");
  if (password !== repeat) back("The two passwords are not the same.");

  const admin = supabaseAdmin();
  const { data: invite } = await admin
    .from("login_allowlist")
    .select("email, invite_code_hash, invite_expires_at, failed_attempts, claimed_at")
    .eq("email", email)
    .maybeSingle();

  const usable =
    invite?.invite_code_hash &&
    !invite.claimed_at &&
    invite.failed_attempts < MAX_ATTEMPTS &&
    invite.invite_expires_at &&
    new Date(invite.invite_expires_at).getTime() > Date.now();
  if (!invite || !usable) back(NO_MATCH);

  if (!sameHash(hashCode(code), invite!.invite_code_hash!)) {
    // Count wrong guesses; after MAX_ATTEMPTS the code stops working.
    await admin
      .from("login_allowlist")
      .update({ failed_attempts: invite!.failed_attempts + 1 })
      .eq("email", email);
    back(NO_MATCH);
  }

  // Claim first, so the same code cannot be used twice at the same moment.
  const { data: claimed } = await admin
    .from("login_allowlist")
    .update({ claimed_at: new Date().toISOString(), invite_code_hash: null })
    .eq("email", email)
    .is("claimed_at", null)
    .select("email");
  if (!claimed || claimed.length === 0) back(NO_MATCH);

  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true, // the invite code proves the person got the owner's message
    user_metadata: { name },
  });
  if (error) {
    // Give the invite back so the person can try again.
    await admin.from("login_allowlist").update({ claimed_at: null, invite_code_hash: hashCode(code) }).eq("email", email);
    back("Could not create your login. Try again, or ask the owner.");
  }

  // Boards the admin chose in a board's Share dialog when inviting this email.
  const { data: pendingBoards } = await admin.from("board_invites").select("board_id, role").eq("email", email);
  const newUserId = created?.user?.id;
  if (newUserId && pendingBoards?.length) {
    await admin.from("board_members").upsert(
      pendingBoards.map((p) => ({ board_id: p.board_id, user_id: newUserId, role: p.role })),
      { onConflict: "board_id,user_id" },
    );
  }
  await admin.from("board_invites").delete().eq("email", email);

  const supabase = await supabaseServer();
  const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
  if (signInError) redirect("/login?error=" + encodeURIComponent("Your login is ready. Sign in with your new password."));
  redirect("/boards");
}
