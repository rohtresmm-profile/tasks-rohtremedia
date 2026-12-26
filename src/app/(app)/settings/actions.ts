"use server";

// Settings page actions: the crew profile, the password, and "mark all
// notifications read".
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { appUrl } from "@/lib/app-url";
import { LIMIT, MAX_SKILLS, PHONE, SKILL_NAME, passColor, type CrewProfile } from "@/lib/crew";

const back = (key: "error" | "ok", msg: string) => redirect(`/settings?tab=security&${key}=${encodeURIComponent(msg)}`);

/** Saves Settings > Profile. Each person can only write their own rows (database rules). */
export async function saveProfile(p: CrewProfile): Promise<{ ok: true; profile: CrewProfile } | { ok: false; error: string }> {
  const me = await requireMe();
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
  const clean: CrewProfile = {
    name: text(p?.name, LIMIT.name), job: text(p?.job, LIMIT.job), hours: text(p?.hours, LIMIT.hours), phone: text(p?.phone, LIMIT.phone),
    about: typeof p?.about === "string" ? p.about.trim().slice(0, LIMIT.about) : "",
    skills: [...new Set(Array.isArray(p?.skills) ? p.skills : [])].filter((s) => typeof s === "string" && Object.hasOwn(SKILL_NAME, s)).slice(0, MAX_SKILLS),
    color: passColor(p?.color), shared: p?.shared === true,
  };
  if (!clean.name) return { ok: false, error: "Your name cannot be empty." };
  if (!PHONE.test(clean.phone)) return { ok: false, error: "The phone number can only have digits, spaces and + ( ) - ." };

  const supabase = await supabaseServer();
  if (clean.name !== me.name) {
    const { error } = await supabase.from("profiles").update({ name: clean.name }).eq("id", me.id);
    if (error) return { ok: false, error: "Could not save your name." };
  }
  const { name: _name, phone, shared, ...details } = clean;
  const more = details.job || details.about || details.hours || details.skills.length || details.color !== "ink" || phone;
  const [a, b] = await Promise.all([
    supabase.from("profile_details").upsert({ user_id: me.id, ...details }, { onConflict: "user_id" }),
    supabase.from("profile_contacts").upsert({ user_id: me.id, phone, shared }, { onConflict: "user_id" }),
  ]);
  // Until the database update is applied the two tables do not exist: a new name alone is then still saved.
  const missing = (e: { code?: string } | null) => e?.code === "PGRST205" || e?.code === "42P01";
  if (missing(a.error) || missing(b.error)) {
    if (more) return { ok: false, error: "Only your name can be saved until the database update is applied." };
  } else if (a.error || b.error) return { ok: false, error: "Could not save your profile. Try again in a moment." };
  revalidatePath("/", "layout");
  return { ok: true, profile: clean };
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
  if (!(await emailReady())) return { ok: false, error: "Email is not connected yet. Add RESEND_API_KEY and DIGEST_FROM to the server settings (see docs/setup.md, Phase 6)." };
  if (!process.env.SUPABASE_SECRET_KEY) return { ok: false, error: "SUPABASE_SECRET_KEY is not set on the server." };
  const r = await runDigest({ appUrl: await appUrl(), onlyUser: me.id, sendEmpty: true });
  if (r.sent) return { ok: true, text: `Test digest sent to ${me.email}. It can take a minute to arrive; check spam the first time.` };
  return { ok: false, error: r.errors[0] ?? "Could not send the test digest." };
}
