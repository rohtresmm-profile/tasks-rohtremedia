import "server-only";

// Shared helpers for the admin panel (/admin). Server only: these use the
// secret key, which bypasses row-level security, so every caller must check
// requireAdmin() first.
import { randomInt } from "node:crypto";
import { cookies } from "next/headers";
import type { Me } from "./auth";
import type { Json } from "./database.types";
import { supabaseAdmin } from "./supabase/admin";

/** Writes one line to the admin audit log. Never put passwords or codes in `details`. */
export async function audit(actor: Me, action: string, targetLabel: string, details: Record<string, Json> = {}) {
  const { error } = await supabaseAdmin().from("admin_audit").insert({
    actor_id: actor.id,
    actor_label: actor.name || actor.email,
    action,
    target_label: targetLabel,
    details,
  });
  // The action itself already happened; a failed log line must not hide that.
  if (error) console.error("admin_audit insert failed:", error.message);
}

export type AuthInfo = { lastSignIn: string | null; bannedUntil: string | null; createdAt: string | null };

/** Sign-in data that only Supabase Auth has (last sign-in, ban). Up to 1,000 people. */
export async function authInfo(): Promise<Map<string, AuthInfo>> {
  const { data, error } = await supabaseAdmin().auth.admin.listUsers({ page: 1, perPage: 1000 });
  const map = new Map<string, AuthInfo>();
  if (error || !data) return map;
  for (const u of data.users) {
    map.set(u.id, {
      lastSignIn: u.last_sign_in_at ?? null,
      bannedUntil: (u as { banned_until?: string | null }).banned_until ?? null,
      createdAt: u.created_at ?? null,
    });
  }
  return map;
}

// No 0/O, 1/I/l: easy to read out and type.
const PASS_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
/** A temporary password the admin passes on privately; the person changes it under Account. */
export function newTempPassword(): string {
  let p = "";
  for (let i = 0; i < 16; i++) p += PASS_CHARS[randomInt(PASS_CHARS.length)];
  return `${p.slice(0, 4)}-${p.slice(4, 8)}-${p.slice(8, 12)}-${p.slice(12)}`;
}

// ---------------------------------------------------------------- show-once secrets
// Invite codes, temporary passwords, API keys and webhook secrets are shown to the admin once, through a
// short-lived, http-only cookie scoped to /admin. They never go in a URL.
export type Secret = { kind: "invite" | "password" | "apikey" | "webhook"; who: string; email: string; value: string };
const SECRET_COOKIE = "admin_secret";

export async function showOnce(secret: Secret) {
  (await cookies()).set(SECRET_COOKIE, JSON.stringify(secret), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/admin",
    maxAge: 300,
  });
}

export async function readSecret(): Promise<Secret | null> {
  const raw = (await cookies()).get(SECRET_COOKIE)?.value;
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Secret>;
    if ((v.kind === "invite" || v.kind === "password" || v.kind === "apikey" || v.kind === "webhook") && typeof v.value === "string" && typeof v.who === "string" && typeof v.email === "string") {
      return v as Secret;
    }
  } catch {}
  return null;
}

/** Only /admin pages are valid "come back here" targets after an action. */
export function safeAdminPath(v: unknown, fallback = "/admin"): string {
  return typeof v === "string" && /^\/admin(\/[A-Za-z0-9/_-]*)?(#[a-z-]+)?$/.test(v) ? v : fallback;
}
