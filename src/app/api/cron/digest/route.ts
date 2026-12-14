// Phase 6: the daily email digest (src/lib/digest.ts). Called once a day by
// the scheduler in vercel.json; protected by CRON_SECRET (src/lib/cron-auth.ts).
// Each person gets at most one digest per India-time day; "?force=1" sends
// again today (for testing).
import { cronAllowed } from "@/lib/cron-auth";
import { emailReady, runDigest } from "@/lib/digest";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!cronAllowed(request)) return new Response("Unauthorized", { status: 401 });
  if (!emailReady()) return Response.json({ sent: 0, error: "Email is not connected yet: set RESEND_API_KEY and DIGEST_FROM." }, { status: 503 });
  if (!process.env.SUPABASE_SECRET_KEY) return Response.json({ sent: 0, error: "SUPABASE_SECRET_KEY is not set." }, { status: 503 });
  const url = new URL(request.url);
  const appUrl = (process.env.APP_URL ?? "").trim().replace(/\/+$/, "") || url.origin;
  const result = await runDigest({ appUrl, force: url.searchParams.get("force") === "1" });
  return Response.json(result);
}
