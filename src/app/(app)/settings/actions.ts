"use server";

// Settings page actions: profile name and password (moved here from
// /account), and "mark all notifications read".
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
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
