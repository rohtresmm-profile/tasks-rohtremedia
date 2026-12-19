import "server-only";

// Card search for the top bar (quick results) and the Advanced search page
// (owner, 2026-12-19). Row-level security limits rows to boards the person can
// open. Matches the three titles (and, if asked, the description), or a card
// code like TFV-042. Characters with a meaning in the filter syntax are
// removed first, so typed text can never change the query.
import { supabaseServer } from "@/lib/supabase/server";

export type SearchHit = {
  id: string; number: number; title: string; code: string; boardName: string; listName: string;
  archived: boolean; complete: boolean; updatedAt: string; snippet: string | null;
};

export type SearchOpts = {
  q: string;
  limit?: number;
  boardIds?: string[];        // only these boards
  archived?: boolean;         // include archived cards and closed boards (default true, marked in the list)
  descriptions?: boolean;     // also search card descriptions
  since?: string | null;      // ISO time: updated after this
  sort?: "relevance" | "updated";
};

const clean = (q: string) => q.replace(/[%_\\,().*"':]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);

export async function searchCards(o: SearchOpts): Promise<SearchHit[]> {
  const q = o.q.trim().slice(0, 100);
  if (!q) return [];
  const limit = Math.min(Math.max(o.limit ?? 50, 1), 100);
  const supabase = await supabaseServer();
  const { data: boards } = await supabase.from("boards").select("id, code, name, archived_at");
  const boardById = new Map((boards ?? []).map((b) => [b.id, b]));
  const inScope = (boardId: string) => {
    const b = boardById.get(boardId);
    if (!b) return false;
    if (o.boardIds?.length && !o.boardIds.includes(boardId)) return false;
    if (o.archived === false && b.archived_at) return false;
    return true;
  };

  const cols = "id, board_id, list_id, number, title_a, title_b, title_c, title_chosen, description, archived_at, completed_at, updated_at";
  type Row = { id: string; board_id: string; list_id: string; number: number; title_a: string | null; title_b: string | null; title_c: string | null;
    title_chosen: string | null; description: string | null; archived_at: string | null; completed_at: string | null; updated_at: string };
  const rows: Row[] = [];

  // a card code (TFV-042, tfv42) goes first
  const code = /^([A-Za-z][A-Za-z0-9]{1,5})-?(\d{1,6})$/.exec(q.replace(/\s+/g, ""));
  if (code) {
    const b = (boards ?? []).find((x) => x.code === code[1].toUpperCase());
    if (b) {
      const { data } = await supabase.from("cards").select(cols).eq("board_id", b.id).eq("number", Number(code[2])).limit(1);
      rows.push(...((data ?? []) as Row[]));
    }
  }

  const term = clean(q);
  if (term.length >= 2) {
    const like = `%${term}%`;
    const fields = ["title_a", "title_b", "title_c", ...(o.descriptions ? ["description"] : [])];
    let query = supabase.from("cards").select(cols).eq("is_template", false).or(fields.map((f) => `${f}.ilike.${like}`).join(","));
    if (o.archived === false) query = query.is("archived_at", null);
    if (o.since) query = query.gte("updated_at", o.since);
    if (o.boardIds?.length) query = query.in("board_id", o.boardIds);
    const { data } = await query.order("updated_at", { ascending: false }).limit(limit * 2);
    for (const r of (data ?? []) as Row[]) if (!rows.some((x) => x.id === r.id)) rows.push(r);
  }

  const kept = rows.filter((r) => inScope(r.board_id) && (!o.since || r.updated_at >= o.since));
  const listIds = [...new Set(kept.map((r) => r.list_id))];
  const { data: lists } = listIds.length ? await supabase.from("lists").select("id, name").in("id", listIds) : { data: [] };
  const listName = new Map((lists ?? []).map((l) => [l.id, l.name]));
  const low = term.toLowerCase();

  const hits = kept.map((r): SearchHit & { rank: number } => {
    const chosen = r.title_chosen === "b" ? r.title_b : r.title_chosen === "c" ? r.title_c : r.title_a;
    const title = chosen || r.title_a || r.title_b || r.title_c || "Untitled";
    const b = boardById.get(r.board_id)!;
    const inTitle = [r.title_a, r.title_b, r.title_c].some((t) => t?.toLowerCase().includes(low));
    let snippet: string | null = null;
    if (o.descriptions && !inTitle && r.description) {
      const at = r.description.toLowerCase().indexOf(low);
      if (at >= 0) snippet = `${at > 40 ? "…" : ""}${r.description.slice(Math.max(0, at - 40), at + 120).replace(/\s+/g, " ").trim()}…`;
    }
    const t = title.toLowerCase();
    const rank = t === low ? 0 : t.startsWith(low) ? 1 : inTitle ? 2 : 3;
    return {
      id: r.id, number: r.number, title, code: b.code, boardName: b.name, listName: listName.get(r.list_id) ?? "",
      archived: Boolean(r.archived_at || b.archived_at), complete: Boolean(r.completed_at), updatedAt: r.updated_at, snippet, rank,
    };
  });
  if (o.sort !== "updated") hits.sort((a, b) => a.rank - b.rank || Number(a.archived) - Number(b.archived) || b.updatedAt.localeCompare(a.updatedAt));
  else hits.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return hits.slice(0, limit).map(({ rank: _rank, ...h }) => h);
}
