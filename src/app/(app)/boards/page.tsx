import Link from "next/link";
import { OpenCreateBoard } from "@/components/shell/open-create-board";
import { Avatar, Flash, LogoMark } from "@/components/brand";
import { BoardStar } from "@/components/board/board-star";
import { boardBgThumb } from "@/lib/board-bg";
import { IconBoards, IconClock, IconPlus, IconStar } from "@/components/icons";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Boards" };
type Search = Promise<Record<string, string | string[] | undefined>>;

const RECENT = 4;

// Boards home, laid out like Trello: Starred boards, Recently viewed, then
// every board in the workspace. Row-level security decides which boards
// this person sees. Each tile opens the live board at /b/CODE; the star on a
// tile adds or removes it from Starred.
export default async function BoardsPage({ searchParams }: { searchParams: Search }) {
  const me = await requireMe();
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : "";
  const supabase = await supabaseServer();

  const [{ data: boards }, { data: members }, { data: people }, { data: stars }, { data: visits }] = await Promise.all([
    supabase.from("boards").select("id, name, code, client_name, background").is("archived_at", null).order("name"),
    supabase.from("board_members").select("board_id, user_id, role"),
    supabase.from("profiles").select("id, name, email"),
    supabase.from("board_stars").select("board_id, created_at").eq("user_id", me.id).order("created_at"),
    supabase.from("board_visits").select("board_id, visited_at").eq("user_id", me.id).order("visited_at", { ascending: false }).limit(20),
  ]);
  const nameOf = new Map((people ?? []).map((p) => [p.id, p.name || p.email]));
  const firstName = (me.name || me.email).split(/[\s@]/)[0];
  const all = boards ?? [];
  const byId = new Map(all.map((b) => [b.id, b]));
  const starredIds = new Set((stars ?? []).map((s) => s.board_id));
  const starred = (stars ?? []).map((s) => byId.get(s.board_id)).filter((b): b is (typeof all)[number] => Boolean(b));
  const recent = (visits ?? []).map((v) => byId.get(v.board_id)).filter((b): b is (typeof all)[number] => Boolean(b)).slice(0, RECENT);

  const tile = (b: (typeof all)[number], where: string) => {
    const team = (members ?? []).filter((m) => m.board_id === b.id);
    const myRole = team.find((m) => m.user_id === me.id)?.role ?? (me.isOwner ? "admin" : "");
    return (
      <div key={`${where}-${b.id}`} className="bt-wrap">
        <Link href={`/b/${b.code}`} className="board-tile" style={{ "--tile": boardBgThumb(b.background, b.code) } as React.CSSProperties}>
          <div className="board-tile-top">
            <span className="code">{b.code}</span>
            {myRole && <span className="role-pill">{myRole}</span>}
          </div>
          <h2>{b.name}</h2>
          <p>{b.client_name || "No client set"}</p>
          <div className="board-tile-foot">
            <div className="avatar-stack">
              {team.slice(0, 4).map((m) => <Avatar key={m.user_id} name={nameOf.get(m.user_id) ?? "?"} size={24} />)}
              {team.length > 4 && <span className="avatar-more">+{team.length - 4}</span>}
            </div>
          </div>
        </Link>
        <span className={`bt-star${starredIds.has(b.id) ? " is-on" : ""}`}>
          <BoardStar key={String(starredIds.has(b.id))} boardId={b.id} starred={starredIds.has(b.id)} />
        </span>
      </div>
    );
  };

  return (
    <div className="page-inner">
      <Flash error={error} />
      <div className="page-head bs-page-head">
        <span className="bs-page-icon" aria-hidden="true"><IconBoards size={20} /></span>
        <div>
          <h1>Boards</h1>
          <p className="lede">Welcome back, {firstName}. {me.isOwner ? "You can see every board." : "These are the boards you are on."}</p>
        </div>
        <div className="page-head-actions">
          {me.isOwner && (
            <OpenCreateBoard className="btn btn-primary">
              <IconPlus size={16} /> Create board
            </OpenCreateBoard>
          )}
        </div>
      </div>

      {all.length === 0 ? (
        <div className="empty">
          <h2>No boards yet</h2>
          <p>{me.isOwner ? "Create the first board for a client or channel." : "Ask the owner to add you to a board."}</p>
          {me.isOwner && (
            <OpenCreateBoard className="btn btn-primary"><IconPlus size={16} /> Create board</OpenCreateBoard>
          )}
        </div>
      ) : (
        <>
          {starred.length > 0 && (
            <section className="bs-section">
              <h2 className="bs-head"><IconStar size={18} /> Starred boards</h2>
              <div className="board-grid">{starred.map((b) => tile(b, "star"))}</div>
            </section>
          )}

          {/* Recently viewed only helps once there are more boards than fit in one row */}
          {recent.length > 0 && all.length > 4 && (
            <section className="bs-section">
              <h2 className="bs-head"><IconClock size={18} /> Recently viewed</h2>
              <div className="board-grid">{recent.map((b) => tile(b, "recent"))}</div>
            </section>
          )}

          <section className="bs-section">
            <div className="bs-ws">
              <span className="bs-ws-name"><LogoMark size={30} />
                <span><b>RohTre Media</b><small>Workspace · {all.length} {all.length === 1 ? "board" : "boards"}</small></span>
              </span>
            </div>
            <div className="board-grid">
              {all.map((b) => tile(b, "all"))}
              {me.isOwner && (
                <OpenCreateBoard className="board-tile board-tile-new">
                  <span className="board-tile-plus"><IconPlus size={22} /></span>
                  <span>Create new board</span>
                </OpenCreateBoard>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
