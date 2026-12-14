import "server-only";

// Scheduled jobs (/api/cron/*) are called by the scheduler in vercel.json with
// "Authorization: Bearer <CRON_SECRET>" (Vercel sends this header itself when
// CRON_SECRET is set). Anyone without the secret gets 401.
import { timingSafeEqual } from "node:crypto";

export function cronAllowed(request: Request): boolean {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret.length < 16) return false;
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}
