import "server-only";

// Finishes running dubs: asks ElevenLabs, saves ready audio in R2, marks the
// dub ready or failed (the database then sends the 🔔). Used by
//   1. the open board, every few seconds (refreshDubs);
//   2. /api/cron/dubs, called by the database every minute while a dub runs,
//      so a dub finishes when nobody has Rohtrello open;
//   3. the server that started a dub, when it is not on Vercel (localhost):
//      the database cannot reach a computer, so that server watches its own.
// All three may run at once: whoever saves a dub first takes it for 5 minutes.
import { appUrl } from "@/lib/app-url";
import { dubAudio, dubKey, dubStatus } from "@/lib/dubbing";
import { signR2 } from "@/lib/r2";
import { supabaseAdmin } from "@/lib/supabase/admin";

const LEASE = 5 * 60_000;
const GIVE_UP = 6 * 60 * 60_000;
const BUDGET = 240_000; // start no new save after this long (the route may run 5 minutes)

/** Check running dubs (one board, some ids, or all). Returns how many finished and how many still run. */
export async function finishDubs(only: { boardId?: string; ids?: string[] } = {}): Promise<{ changed: number; running: number }> {
  const db = supabaseAdmin();
  let q = db.from("dubs").select("id, board_id, el_id, target_lang, created_at").eq("status", "dubbing");
  if (only.boardId) q = q.eq("board_id", only.boardId);
  if (only.ids) q = q.in("id", only.ids);
  const { data } = await q.order("created_at").limit(40);
  const rows = data ?? [];
  if (!rows.length) return { changed: 0, running: 0 };
  const key = await dubKey();
  if (!key) return { changed: 0, running: rows.length };

  const until = Date.now() + BUDGET;
  let changed = 0;
  const fail = async (id: string, error: string) => {
    const { data: done } = await db.from("dubs").update({ status: "failed", error: error.slice(0, 480), busy_until: null }).eq("id", id).eq("status", "dubbing").select("id");
    changed += done?.length ?? 0;
  };

  const states = await Promise.all(rows.map((d) => (d.el_id ? dubStatus(key, d.el_id) : null)));
  for (const [i, d] of rows.entries()) {
    const s = states[i];
    if (s?.status === "failed") { await fail(d.id, s.error || "ElevenLabs could not dub this video."); continue; }
    if (s?.status === "dubbed" && d.el_id && Date.now() < until) {
      const { data: mine } = await db.from("dubs").update({ busy_until: new Date(Date.now() + LEASE).toISOString() })
        .eq("id", d.id).eq("status", "dubbing").or(`busy_until.is.null,busy_until.lt.${new Date().toISOString()}`).select("id");
      if (!mine?.length) continue; // someone else is saving it
      if (await save(d.id, d.board_id, key, d.el_id, d.target_lang, s.duration)) { changed++; continue; }
    }
    // not ready, or not saved (tried again when the 5 minutes are over)
    if (Date.now() - new Date(d.created_at).getTime() > GIVE_UP) await fail(d.id, "This dub did not finish within 6 hours. Start it again.");
  }
  return { changed, running: rows.length - changed };
}

async function save(id: string, boardId: string, key: string, elId: string, lang: string, duration: number | null): Promise<boolean> {
  const audio = await dubAudio(key, elId, lang);
  if (!audio) return false;
  const ext = audio.type.includes("mp4") ? "mp4" : audio.type.includes("wav") ? "wav" : "mp3";
  const storage = `boards/${boardId}/dubs/${id}.${ext}`;
  try {
    const put = await fetch(signR2("PUT", storage, { expires: 900, contentType: audio.type }), {
      method: "PUT", headers: { "Content-Type": audio.type }, body: audio.data, signal: AbortSignal.timeout(120_000),
    });
    if (!put.ok) return false;
  } catch { return false; }
  const db = supabaseAdmin();
  const { data: done, error } = await db.from("dubs").update({ status: "ready", storage_key: storage, bytes: audio.data.length, duration_s: duration, busy_until: null })
    .eq("id", id).eq("status", "dubbing").select("id");
  if (done?.length) return true;
  // nothing updated: was the dub deleted while its audio was being saved? Then do not leave the file behind.
  // (If it still exists, another worker finished it with this same file: keep it.)
  if (!error) {
    const { data: still, error: unsure } = await db.from("dubs").select("id").eq("id", id).maybeSingle();
    if (!still && !unsure) await db.from("storage_deletions").upsert({ key: storage, reason: "dub deleted" }, { onConflict: "key", ignoreDuplicates: true });
  }
  return false;
}

/** Tell the database where to call us. Only a public https address counts, so localhost never registers. */
export async function registerDubWorker(): Promise<void> {
  const url = await appUrl();
  if (/^https:\/\/[^\s/]+$/.test(url) && !/^https:\/\/(localhost|127\.)/.test(url)) await supabaseAdmin().rpc("dub_worker_register", { p_url: url });
}

/** Localhost: watch the dubs this server started until they are finished, whatever page is open. */
export async function watchDubs(ids: string[]): Promise<void> {
  const until = Date.now() + GIVE_UP;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 15_000));
    try { if ((await finishDubs({ ids })).running === 0) return; } catch { /* no connection for a moment: next round */ }
  }
}
