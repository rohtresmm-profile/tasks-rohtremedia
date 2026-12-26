// Finishes dubs in the background (src/lib/dub-worker.ts). Called every minute
// by the database while a dub is running (private.run_dub_worker), with the
// database's own secret; CRON_SECRET works too, for testing by hand. Answers
// at once and does the work after that, because saving audio can take minutes.
import { after } from "next/server";
import { cronAllowed } from "@/lib/cron-auth";
import { finishDubs } from "@/lib/dub-worker";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function allowed(request: Request): Promise<boolean> {
  if (cronAllowed(request)) return true;
  const secret = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!secret) return false;
  const { data } = await supabaseAdmin().rpc("dub_worker_ok", { p_secret: secret });
  return data === true;
}

export async function POST(request: Request) {
  if (!(await allowed(request))) return new Response("Unauthorized", { status: 401 });
  after(() => finishDubs());
  return Response.json({ ok: true }, { status: 202 });
}
