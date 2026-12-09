// Phase 5: empties the storage_deletions queue (files of expired, deleted or
// replaced cards) by removing them from R2. Called by the scheduler in
// vercel.json with "Authorization: Bearer <CRON_SECRET>" (Vercel sends this
// header itself when CRON_SECRET is set). Anyone without the secret gets 401.
import { timingSafeEqual } from "node:crypto";
import { drainStorageQueue } from "@/lib/file-store";

export const dynamic = "force-dynamic";

function allowed(request: Request): boolean {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret.length < 16) return false;
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(request: Request) {
  if (!allowed(request)) return new Response("Unauthorized", { status: 401 });
  let total = { removed: 0, failed: 0, queued: 0 };
  // Up to 4 rounds of 500 per run; anything left waits for the next run.
  for (let i = 0; i < 4; i++) {
    const r = await drainStorageQueue(500);
    total = { removed: total.removed + r.removed, failed: total.failed + r.failed, queued: total.queued + r.queued };
    if (r.queued < 500 || r.removed === 0) break;
  }
  return Response.json(total);
}
