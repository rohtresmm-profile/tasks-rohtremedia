// Phase 5: empties the storage_deletions queue (files of expired, deleted or
// replaced cards) by removing them from R2. Called daily by the scheduler in
// vercel.json; protected by CRON_SECRET (src/lib/cron-auth.ts).
import { cronAllowed } from "@/lib/cron-auth";
import { drainStorageQueue } from "@/lib/file-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!cronAllowed(request)) return new Response("Unauthorized", { status: 401 });
  let total = { removed: 0, failed: 0, queued: 0 };
  // Up to 4 rounds of 500 per run; anything left waits for the next run.
  for (let i = 0; i < 4; i++) {
    const r = await drainStorageQueue(500);
    total = { removed: total.removed + r.removed, failed: total.failed + r.failed, queued: total.queued + r.queued };
    if (r.queued < 500 || r.removed === 0) break;
  }
  return Response.json(total);
}
