import Link from "next/link";
import { tint } from "@/components/brand";
import { cardCode } from "@/components/board/live-board";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Search" };
type Search = Promise<Record<string, string | string[] | undefined>>;

// Card search across every board this person can open (row-level security
// filters the rows). Matches titles A, B and C, or a card code like TFV-042.
export default async function SearchPage({ searchParams }: { searchParams: Search }) {
  await requireMe();
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 100);
  const supabase = await supabaseServer();

  const { data: boards } = await supabase.from("boards").select("id, code, name").is("archived_at", null);
  const boardById = new Map((boards ?? []).map((b) => [b.id, b]));
  type Row = { id: string; board_id: string; number: number; title_a: string | null; title_b: string | null; title_c: string | null };
  let rows: Row[] = [];

  if (q) {
    const code = /^([A-Za-z][A-Za-z0-9]{1,5})-?(\d{1,6})$/.exec(q.replace(/\s+/g, ""));
    if (code) {
      const b = (boards ?? []).find((x) => x.code === code[1].toUpperCase());
      if (b) {
        const { data } = await supabase.from("cards").select("id, board_id, number, title_a, title_b, title_c")
          .eq("board_id", b.id).eq("number", Number(code[2])).is("archived_at", null);
        rows = data ?? [];
      }
    }
    // Plain-text match on the three titles. Characters with a meaning in the
    // filter syntax are removed first, so a search can never change the query.
    const term = q.replace(/[%_\,().*"']/g, " ").replace(/\s+/g, " ").trim();
    if (term.length >= 2) {
      const like = `%${term}%`;
      const { data } = await supabase
        .from("cards")
        .select("id, board_id, number, title_a, title_b, title_c")
        .is("archived_at", null)
        .or(`title_a.ilike.${like},title_b.ilike.${like},title_c.ilike.${like}`)
        .order("updated_at", { ascending: false })
        .limit(50);
      for (const r of data ?? []) if (!rows.some((x) => x.id === r.id)) rows.push(r);
    }
  }
  rows = rows.filter((r) => boardById.has(r.board_id));

  return (
    <div className="page-inner narrow-page">
      <div className="page-head">
        <div>
          <p className="eyebrow">Search</p>
          <h1>{q ? <>Cards matching “{q}”</> : "Search cards"}</h1>
          <p className="lede">Search by title, or type a card code like TFV-042.</p>
        </div>
      </div>
      <form action="/search" className="search-box search-box-lg" role="search">
        <input name="q" defaultValue={q} placeholder="Title or card code" aria-label="Search cards" autoFocus />
        <button type="submit" className="btn btn-dark btn-sm">Search</button>
      </form>
      {q && (
        <section className="panel search-results">
          {rows.length === 0 ? (
            <p className="muted-sm">No cards found on your boards.</p>
          ) : (
            <ul className="mini-list">
              {rows.map((r) => {
                const b = boardById.get(r.board_id)!;
                return (
                  <li key={r.id}>
                    <Link href={`/b/${b.code}?card=${r.number}`}>
                      <span className="board-chip" style={{ background: tint(b.code) }}>{b.code.slice(0, 2)}</span>
                      <span className="mini-name">{r.title_a || r.title_b || r.title_c || "Untitled"}</span>
                      <span className="card-code">{cardCode(b.code, r.number)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
