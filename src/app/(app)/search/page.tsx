import Link from "next/link";
import { IconArchive, IconBoards, IconCheck, IconClock, IconClose, IconSearch, IconStar, IconText } from "@/components/icons";
import { SideBack } from "@/components/shell/side-back";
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

  const group = (icon: React.ReactNode, title: string, body: React.ReactNode) => (
    <section className="pg-group"><h2>{icon} {title}</h2>{body}</section>
  );
  const chip = (to: string, on: boolean, name: string, code?: string) => (
    <Link key={code ?? name} href={to} className="pg-chip" aria-current={on ? "true" : undefined}>
      {code && <span className="pg-chip-code" aria-hidden="true">{code.slice(0, 2)}</span>}<span>{name}</span>
    </Link>
  );

  return (
    <div className="pg-split">
      <aside className="pg-side" aria-label="Search filters">
        <SideBack href="/boards" section="Search" to="boards" />
        {group(<IconSearch size={16} />, "Sort card results", <div className="pg-chips">
          {chip(href({ sort: null }), sort === "relevance", "Best match")}
          {chip(href({ sort: "updated" }), sort === "updated", "By last updated")}
        </div>)}
        {group(<IconClock size={16} />, "Filter by last updated", <div className="pg-chips">
          {WHEN.map((w) => chip(href({ when: when?.id === w.id ? null : w.id }), when?.id === w.id, w.name))}
        </div>)}
        {group(<IconBoards size={16} />, "Filter by board", (boards ?? []).length === 0
          ? <p className="ui-help">No boards yet.</p>
          : <div className="pg-chips">{(boards ?? []).map((b) => chip(toggleBoard(b.code), picked.includes(b.code), b.name, b.code))}</div>)}
        {group(<IconArchive size={16} />, "Closed boards and archived cards", <div className="pg-chips">
          {chip(href({ archived: hideArchived ? null : "hide" }), hideArchived, "Do not show archived")}
        </div>)}
        {group(<IconStar size={16} />, "Starred boards", <div className="pg-chips">
          {chip(href({ starred: starredOnly ? null : "1" }), starredOnly, "Only starred boards")}
        </div>)}
        {group(<IconText size={16} />, "Card descriptions", <div className="pg-chips">
          {chip(href({ desc: desc ? null : "1" }), desc, "Include descriptions")}
        </div>)}
      </aside>

      <div className="pg-main">
        <div className="pg-col">
          <h1 className="pg-title">Search</h1>
          <form action="/search" className="ui-search pg-find" role="search">
            {sort === "updated" && <input type="hidden" name="sort" value="updated" />}
            {when && <input type="hidden" name="when" value={when.id} />}
            {picked.length > 0 && <input type="hidden" name="boards" value={picked.join(",")} />}
            {hideArchived && <input type="hidden" name="archived" value="hide" />}
            {desc && <input type="hidden" name="desc" value="1" />}
            {starredOnly && <input type="hidden" name="starred" value="1" />}
            <IconSearch size={16} />
            <input key={q} className="ui-input" name="q" defaultValue={q} placeholder="Card title or code, like TFV-042" aria-label="Search cards" maxLength={100} autoComplete="off" autoFocus />
            {q && <Link href={href({ q: null })} className="ui-icon-btn" aria-label="Clear search"><IconClose size={16} /></Link>}
          </form>

          {!q ? (
            <p className="pg-none">Type a card title or a card code. Use the filters on the left to narrow it down.</p>
          ) : (
            <section aria-label="Results">
              <h2 className="pg-count">Cards <span>{hits.length}{hits.length === 60 ? "+" : ""}</span></h2>
              {hits.length === 0 ? (
                <p className="pg-none">No cards match. Try fewer words, another board, or include descriptions.</p>
              ) : (
                <ul className="pg-list">
                  {hits.map((h) => (
                    <li key={h.id}>
                      <Link href={`/b/${h.code}?card=${h.number}`} className="pg-hit">
                        <span className="pg-item-icon" data-done={h.complete || undefined} aria-hidden="true">{h.complete ? <IconCheck size={16} /> : h.code.slice(0, 2)}</span>
                        <span className="pg-item-text">
                          <b title={h.title}>{h.title}</b>
                          <small>{cardCode(h.code, h.number)} · {h.boardName}{h.listName ? `: ${h.listName}` : ""}{h.archived ? " · Archived" : ""}</small>
                          {h.snippet && <span className="pg-hit-text">{h.snippet}</span>}
                        </span>
                        <span className="pg-hit-when">Updated {fmtAgo(h.updatedAt).toLowerCase()}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
