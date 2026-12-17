import "server-only";

// The address Rohtrello is opened at, for links in emails, the API docs and
// openapi.json (2026-12-17). Order:
//   1. APP_URL from the server settings (set it on Vercel to
//      https://rohtrello.rohtremedia.com);
//   2. on Vercel's production deployment: the live address below;
//   3. otherwise the address of the current request (localhost while developing).
import { headers } from "next/headers";

export const LIVE_URL = "https://rohtrello.rohtremedia.com";

function fromEnv(): string {
  const env = (process.env.APP_URL ?? "").trim().replace(/\/+$/, "");
  if (env) return env;
  if (process.env.VERCEL_ENV === "production") return LIVE_URL;
  return "";
}

/** For server actions and pages: uses the request headers as the last fallback. */
export async function appUrl(): Promise<string> {
  const env = fromEnv();
  if (env) return env;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** For route handlers that have the request. */
export function appUrlFrom(request: Request): string {
  return fromEnv() || new URL(request.url).origin;
}
