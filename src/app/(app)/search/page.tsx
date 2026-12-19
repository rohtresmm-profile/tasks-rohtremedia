import Link from "next/link";
import { IconArchive, IconBoards, IconCheck, IconClock, IconSearch, IconStar, IconText } from "@/components/icons";
import { requireMe } from "@/lib/auth";
import { searchCards } from "@/lib/card-search";
import { cardCode } from "@/lib/card-code";
import { fmtAgo } from "@/lib/format";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Advanced search" };
type Search = Promise<Record<string, string | string[] | undefined>>;

const WHEN = [
  { id: "24h", name: "Last 24 hours", ms: 86_400_000 },
  { id: "week", name: "Last week", ms: 7 * 86_400_000 },
  { id: "month", name: "Last month", ms: 30 * 86_400_000 },
  { id: "year", name: "Last year", ms: 365 * 86_400_000 },
] as const;

// Advanced search (owner, 2026-12-19), like Trello's: the top bar shows quick
// results; this page adds filters on the left (sort, last updated, boards,
// starred boards, archived cards, descriptions). Every filter is a link that
// changes the address, so a search can be shared or bookmarked.
export default async function SearchPage({ searchParams }: { searchParams: Search }) {
  const me = await requireMe();
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const q = one("q").trim().slice(0, 100);
  const sort = one("sort") === "updated" ? "updated" : "relevance";
  const when = WHEN.find((w) => w.id === one("when"));
  const picked = one("boards").split(",").filter(Boolean);
  const hideArchived = one("archived") === "hide";
  const desc = one("desc") === "1";
  const starredOnly = one("starred") === "1";

  const supabase = await supabaseServer();
  const [{ data: boards }, { data: stars }] = await Promise.all([
    supabase.from("boards").select("id, code, name, background, archived_at").eq("is_template", false).order("name"),
    supabase.from("board_stars").select("board_id").eq("user_id", me.id),
  ]);
  const starred = new Set((stars ?? []).map((s) => s.board_id));
  const pickedIds = (boards ?? []).filter((b) => picked.includes(b.code)).map((b) => b.id);
  const scope = starredOnly ? [...new Set([...(pickedIds.length ? pickedIds : (boards ?? []).map((b) => b.id))].filter((id) => starred.has(id)))] : pickedIds;

  const hits = q ? await searchCards({
    q, limit: 60, sort, descriptions: desc, archived: !hideArchived,
    since: when ? new Date(Date.now() - when.ms).toISOString() : null,
    boardIds: starredOnly && scope.length === 0 ? ["00000000-0000-0000-0000-000000000000"] : scope,
  }) : [];

  // a link that keeps every filter and changes one
  const href = (change: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const cur: Record<string, string> = { q, sort: sort === "updated" ? "updated" : "", when: when?.id ?? "", boards: picked.join(","), archived: hideArchived ? "hide" : "", desc: desc ? "1" : "", starred: starredOnly ? "1" : "" };
    for (const [k, v] of Object.entries({ ...cur, ...change })) if (v) p.set(k, v);
    const s = p.toString();
    return `/search${s ? `?${s}` : ""}`;
  };
  const toggleBoard = (code: string) => {
    const next = picked.includes(code) ? picked.filter((c) => c !== code) : [...picked, code];
    return href({ boards: next.join(",") || null });
  };

  return (
    <div className="as">
      <aside className="as-side" aria-label="Search filters">
        <section className="as-group">
          <h2><IconSearch size={15} /> Sort card results</h2>
          <div className="as-chips">
            <Link href={href({ sort: null })} className={`as-chip${sort === "relevance" ? " is-on" : ""}`}>Best match</Link>
            <Link href={href({ sort: "updated" })} className={`as-chip${sort === "updated" ? " is-on" : ""}`}>By last updated</Link>
          </div>
        </section>
        <section className="as-group">
          <h2><IconClock size={15} /> Filter by last updated</h2>
          <div className="as-chips">
            {WHEN.map((w) => (
              <Link key={w.id} href={href({ when: when?.id === w.id ? null : w.id })} className={`as-chip${when?.id === w.id ? " is-on" : ""}`}>{w.name}</Link>
            ))}
          </div>
        </section>
        <section className="as-group">
          <h2><IconBoards size={15} /> Filter by board</h2>
          {(boards ?? []).length === 0 ? <p className="as-note">No boards yet.</p> : (
            <div className="as-chips">
              {(boards ?? []).map((b) => (
                <Link key={b.id} href={toggleBoard(b.code)} className={`as-chip${picked.includes(b.code) ? " is-on" : ""}`}>
                  <span className="as-dot" aria-hidden="true">{b.code.slice(0, 2)}</span>{b.name}
                </Link>
              ))}
            </div>
          )}
        </section>
        <section className="as-group">
          <h2><IconArchive size={15} /> Closed boards and archived cards</h2>
          <div className="as-chips">
            <Link href={href({ archived: hideArchived ? null : "hide" })} className={`as-chip${hideArchived ? " is-on" : ""}`}>Do not show archived</Link>
          </div>
        </section>
        <section className="as-group">
          <h2><IconStar size={15} /> Starred boards</h2>
          <div className="as-chips">
            <Link href={href({ starred: starredOnly ? null : "1" })} className={`as-chip${starredOnly ? " is-on" : ""}`}>Only starred boards</Link>
          </div>
        </section>
        <section className="as-group">
          <h2><IconText size={15} /> Card descriptions</h2>
          <div className="as-chips">
            <Link href={href({ desc: desc ? null : "1" })} className={`as-chip${desc ? " is-on" : ""}`}>Include descriptions</Link>
          </div>
        </section>
      </aside>

      <main className="as-main">
        <h1>Search</h1>
        <form action="/search" className="as-form" role="search">
          {sort === "updated" && <input type="hidden" name="sort" value="updated" />}
          {when && <input type="hidden" name="when" value={when.id} />}
          {picked.length > 0 && <input type="hidden" name="boards" value={picked.join(",")} />}
          {hideArchived && <input type="hidden" name="archived" value="hide" />}
          {desc && <input type="hidden" name="desc" value="1" />}
          {starredOnly && <input type="hidden" name="starred" value="1" />}
          <IconSearch size={16} />
          <input name="q" defaultValue={q} placeholder="Card title or code, like TFV-042" aria-label="Search cards" maxLength={100} autoFocus />
          {q && <Link href={href({ q: null })} className="as-clear" aria-label="Clear search">×</Link>}
        </form>

        {!q ? (
          <p className="as-hint">Type a card title or a card code. Use the filters on the left to narrow it down.</p>
        ) : (
          <section aria-label="Results">
            <h2 className="as-count">Cards <span>{hits.length}{hits.length === 60 ? "+" : ""}</span></h2>
            {hits.length === 0 ? (
              <p className="as-hint">No cards match. Try fewer words, another board, or include descriptions.</p>
            ) : (
              <ul className="as-list">
                {hits.map((h) => (
                  <li key={h.id}>
                    <Link href={`/b/${h.code}?card=${h.number}`} className="as-row">
                      <span className="as-ico" aria-hidden="true">{h.complete ? <IconCheck size={14} /> : h.code.slice(0, 2)}</span>
                      <span className="as-text">
                        <b>{h.title}</b>
                        <small>{cardCode(h.code, h.number)} · {h.boardName}{h.listName ? `: ${h.listName}` : ""}{h.archived ? " · Archived" : ""}</small>
                        {h.snippet && <span className="as-snip">{h.snippet}</span>}
                      </span>
                      <span className="as-when">Updated {fmtAgo(h.updatedAt).toLowerCase()}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
