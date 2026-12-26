"use server";

// Quick card search for the top bar dropdown (owner, 2026-12-19), and the boards
// you opened last, shown before you type (owner, 2026-12-26).
import { requireMe } from "@/lib/auth";
import { boardBgThumb } from "@/lib/board-bg";
import { searchCards, type SearchHit } from "@/lib/card-search";
import { supabaseServer } from "@/lib/supabase/server";

export async function quickSearch(q: string): Promise<SearchHit[]> {
  await requireMe();
  if (typeof q !== "string" || q.trim().length < 2) return [];
  return searchCards({ q, limit: 10, archived: true });
}

export type RecentBoard = { code: string; name: string; place: string; thumb: string };

/** The last boards this person opened, newest first. Row-level security leaves out boards they can no longer open. */
export async function recentBoards(): Promise<RecentBoard[]> {
  const me = await requireMe();
  const supabase = await supabaseServer();
  const { data } = await supabase.from("board_visits")
    .select("visited_at, boards!inner(code, name, background, archived_at, workspaces(name))")
    .eq("user_id", me.id).is("boards.archived_at", null).order("visited_at", { ascending: false }).limit(8);
  return (data ?? []).map((v) => {
    const b = v.boards as unknown as { code: string; name: string; background: string | null; workspaces: { name: string } | null };
    return { code: b.code, name: b.name, place: b.workspaces?.name ? `${b.code} · ${b.workspaces.name}` : b.code, thumb: boardBgThumb(b.background, b.code) };
  });
}
