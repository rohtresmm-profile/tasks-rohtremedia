"use server";

import { redirect } from "next/navigation";
import { safeNext } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(formData.get("next"));
  const back = (msg: string) =>
    redirect(`/login?error=${encodeURIComponent(msg)}${next !== "/boards" ? `&next=${encodeURIComponent(next)}` : ""}`);

  if (!email || !password) back("Enter your email and password.");

  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  // One message for every failure: never reveal whether an email has a login.
  if (error) back("Wrong email or password.");
  redirect(next);
}
