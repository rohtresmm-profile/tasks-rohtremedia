import "server-only";

// YouTube stats Power-Up (2026-12-23): views, likes and comments of the
// videos on a board's published cards, from the YouTube Data API v3
// (videos.list, part=statistics: 1 quota unit per call of up to 50 videos).
// Stored in public.youtube_stats; refreshed at most every 3 hours, after the
// board page has been sent (next/server after()).
import { youtubeId } from "@/lib/cover";
import { integrationKey } from "@/lib/integrations";
import { supabaseAdmin } from "@/lib/supabase/admin";

const STALE_MS = 3 * 60 * 60 * 1000;
const API = "https://www.googleapis.com/youtube/v3/videos";

// Key: Admin > Integrations first, else YOUTUBE_API_KEY.
export const youtubeReady = async () => Boolean(await integrationKey("youtube"));

type Stat = { views: number | null; likes: number | null; comments: number | null };

async function fetchStats(ids: string[], key: string): Promise<Map<string, Stat>> {
  const out = new Map<string, Stat>();
  for (let i = 0; i < ids.length; i += 50) {
    const url = `${API}?part=statistics&id=${ids.slice(i, i + 50).join(",")}&key=${encodeURIComponent(key)}`;
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`YouTube answered ${res.status}`);
    const body = (await res.json()) as { items?: { id: string; statistics?: Record<string, string | undefined> }[] };
    const num = (v: string | undefined) => (v == null || !/^\d+$/.test(v) ? null : Number(v));
    for (const it of body.items ?? []) {
      out.set(it.id, { views: num(it.statistics?.viewCount), likes: num(it.statistics?.likeCount), comments: num(it.statistics?.commentCount) });
    }
  }
  return out;
}

/**
 * Refreshes the stats of a board's published cards. `force` ignores the
 * 3-hour wait (but not a 5-minute one). Returns how many cards were updated.
 */
export async function refreshYoutubeStats(boardId: string, force = false): Promise<number> {
  const key = await integrationKey("youtube");
  if (!key) return 0;
  const db = supabaseAdmin();
  const { data: on } = await db.from("board_powerups").select("enabled").eq("board_id", boardId).eq("kind", "youtube").maybeSingle();
  if (!on?.enabled) return 0;
  const { data: cards } = await db.from("cards").select("id, published_url, youtube_stats(video_id, fetched_at)")
    .eq("board_id", boardId).is("archived_at", null).not("published_url", "is", null);
  const wait = force ? 5 * 60 * 1000 : STALE_MS;
  const due: { cardId: string; videoId: string }[] = [];
  for (const c of cards ?? []) {
    const vid = c.published_url ? youtubeId(c.published_url) : null;
    if (!vid) continue;
    const s = Array.isArray(c.youtube_stats) ? c.youtube_stats[0] : c.youtube_stats;
    if (s && s.video_id === vid && Date.now() - new Date(s.fetched_at).getTime() < wait) continue;
    due.push({ cardId: c.id, videoId: vid });
  }
  if (!due.length) return 0;
  const stats = await fetchStats([...new Set(due.map((d) => d.videoId))], key);
  const now = new Date().toISOString();
  const rows = due.map((d) => ({ card_id: d.cardId, video_id: d.videoId, ...(stats.get(d.videoId) ?? { views: null, likes: null, comments: null }), fetched_at: now }));
  const { error } = await db.from("youtube_stats").upsert(rows, { onConflict: "card_id" });
  if (error) throw new Error(error.message);
  return rows.length;
}
