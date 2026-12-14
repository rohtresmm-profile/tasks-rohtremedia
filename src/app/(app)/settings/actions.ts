"use server";

// Settings page actions: profile name and password (moved here from
// /account), and "mark all notifications read".
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

const back = (key: "error" | "ok", msg: string) => redirect(`/settings?tab=profile&${key}=${encodeURIComponent(msg)}`);

export async function updateName(formData: FormData) {
  const me = await requireMe();
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 1 || name.length > 80) back("error", "Name must be 1 to 80 characters.");
  const supabase = await supabaseServer();
  const { error } = await supabase.from("profiles").update({ name }).eq("id", me.id);
  if (error) back("error", "Could not save your name.");
  back("ok", "Name saved.");
}

export async function changePassword(formData: FormData) {
  await requireMe();
  const password = String(formData.get("password") ?? "");
  const repeat = String(formData.get("repeat") ?? "");
  if (password.length < 12) back("error", "Use at least 12 characters.");
  if (password !== repeat) back("error", "The two passwords are different.");
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) back("error", `Could not change the password: ${error.message}`);
  back("ok", "Password changed.");
}

export async function readAllNotices() {
  const me = await requireMe();
  const supabase = await supabaseServer();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.id).is("read_at", null);
  revalidatePath("/settings");
}

export async function clearReadNotices() {
  const me = await requireMe();
  const supabase = await supabaseServer();
  await supabase.from("notifications").delete().eq("user_id", me.id).not("read_at", "is", null);
  revalidatePath("/settings");
}

// Phase 6: the daily email digest switch and "send me a test digest now".
export async function setDigestEmail(on: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await requireMe();
  const supabase = await supabaseServer();
  const { error } = await supabase.from("profiles").update({ digest_email: Boolean(on) }).eq("id", me.id);
  if (error) return { ok: false, error: "Could not save the setting." };
  revalidatePath("/settings");
  return { ok: true };
}

export async function sendTestDigest(): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const me = await requireMe();
  if (!me.isOwner) return { ok: false, error: "Only an admin can send a test digest." };
  const { emailReady, runDigest } = await import("@/lib/digest");
  if (!emailReady()) return { ok: false, error: "Email is not connected yet. Add RESEND_API_KEY and DIGEST_FROM to the server settings (see docs/setup.md, Phase 6)." };
  if (!process.env.SUPABASE_SECRET_KEY) return { ok: false, error: "SUPABASE_SECRET_KEY is not set on the server." };
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const appUrl = (process.env.APP_URL ?? "").trim().replace(/\/+$/, "") || `${proto}://${host}`;
  const r = await runDigest({ appUrl, onlyUser: me.id, sendEmpty: true });
  if (r.sent) return { ok: true, text: `Test digest sent to ${me.email}. It can take a minute to arrive; check spam the first time.` };
  return { ok: false, error: r.errors[0] ?? "Could not send the test digest." };
}
