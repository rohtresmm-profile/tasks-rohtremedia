"use server";

// Starts "Continue with Google": Supabase gives the address of Google's own
// page, Google sends the person back to /auth/callback.
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { appUrl } from "@/lib/app-url";
import { safeNext } from "@/lib/auth";
import { NEXT_COOKIE } from "@/lib/google-login";
import { supabaseServer } from "@/lib/supabase/server";

export async function signInWithGoogle(formData: FormData) {
  // Back to the address the person is on now: the sign-in cookies belong to it.
  // Supabase only accepts addresses on its own redirect list.
  const site = (await headers()).get("origin") ?? (await appUrl());
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${site}/auth/callback`, queryParams: { prompt: "select_account" } },
  });
  if (error || !data.url) redirect("/login?error=" + encodeURIComponent("Google sign-in could not start. Use your email and password."));
  (await cookies()).set(NEXT_COOKIE, safeNext(formData.get("next")), {
    httpOnly: true, sameSite: "lax", secure: site.startsWith("https://"), path: "/", maxAge: 600,
  });
  redirect(data.url);
}
