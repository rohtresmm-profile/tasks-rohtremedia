import "server-only";

// Who is signed in, and their profile. Every page and server action that
// needs a login calls one of these; the database rules still apply on top.
import { redirect } from "next/navigation";
import { cache } from "react";
import { supabaseServer } from "./supabase/server";

export type Me = {
  id: string; email: string; name: string; isOwner: boolean;
  /** Feature access set by an admin (Admin > People). Admins always have every feature. */
  aiAccess: boolean; dubAccess: boolean;
};

// cache(): the layout and the page share one lookup per request.
export const getMe = cache(async function getMe(): Promise<Me | null> {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, name, is_owner, suspended_at, ai_access, dub_access")
    .eq("id", id)
    .maybeSingle();
  // No profile (deleted) or suspended by an admin: treat as signed out.
  if (!profile || profile.suspended_at) return null;
  return {
    id: profile.id, email: profile.email, name: profile.name, isOwner: profile.is_owner,
    aiAccess: profile.is_owner || profile.ai_access, dubAccess: profile.is_owner || profile.dub_access,
  };
});

export async function requireMe(): Promise<Me> {
  const me = await getMe();
  // A valid session without a usable profile (deleted or suspended) must be cleared first,
  // or the proxy would bounce between /login and /boards.
  if (!me) redirect("/auth/signout");
  return me;
}

/** Admins (profiles.is_owner in the database) manage people, invites and boards. */
export async function requireAdmin(): Promise<Me> {
  const me = await requireMe();
  if (!me.isOwner) redirect("/boards?error=" + encodeURIComponent("Only an admin can open that page."));
  return me;
}
/** Older name, kept so existing imports keep working. */
export const requireOwner = requireAdmin;

/** Only same-site paths are allowed as a "next" target after login. */
export function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/boards";
}
