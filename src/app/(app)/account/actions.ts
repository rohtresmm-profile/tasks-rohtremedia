"use server";

import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

const back = (key: "error" | "ok", msg: string) => redirect(`/account?${key}=${encodeURIComponent(msg)}`);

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
