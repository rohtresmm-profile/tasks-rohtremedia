import "server-only";

// Who is signed in, and their profile. Every page and server action that
// needs a login calls one of these; the database rules still apply on top.
import { redirect } from "next/navigation";
import { cache } from "react";
import { supabaseServer } from "./supabase/server";

export type Me = { id: string; email: string; name: string; isOwner: boolean };

// cache(): the layout and the page share one lookup per request.
export const getMe = cache(async function getMe(): Promise<Me | null> {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, name, is_owner")
    .eq("id", id)
    .maybeSingle();
  if (!profile) return null;
  return { id: profile.id, email: profile.email, name: profile.name, isOwner: profile.is_owner };
});

export async function requireMe(): Promise<Me> {
  const me = await getMe();
  // A valid session without a profile (deleted login) must be cleared first,
  // or the proxy would bounce between /login and /boards.
  if (!me) redirect("/auth/signout");
  return me;
}

export async function requireOwner(): Promise<Me> {
  const me = await requireMe();
  if (!me.isOwner) redirect("/boards?error=" + encodeURIComponent("Only the owner can open that page."));
  return me;
}

/** Only same-site paths are allowed as a "next" target after login. */
export function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/boards";
}
