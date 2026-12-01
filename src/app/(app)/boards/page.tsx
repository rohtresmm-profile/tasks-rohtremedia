import Link from "next/link";
import { OpenCreateBoard } from "@/components/shell/open-create-board";
import { Avatar, Flash } from "@/components/brand";
import { boardBg } from "@/lib/board-bg";
import { IconPlus } from "@/components/icons";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Boards" };
type Search = Promise<Record<string, string | string[] | undefined>>;

// Boards home: one tile per board you can open (row-level security decides).
// Each tile opens the live board at /b/CODE.
export default async function BoardsPage({ searchParams }: { searchParams: Search }) {
  const me = await requireMe();
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : "";
  const supabase = await supabaseServer();

  const [{ data: boards }, { data: members }, { data: people }] = await Promise.all([
    supabase.from("boards").select("id, name, code, client_name, background").is("archived_at", null).order("name"),
    supabase.from("board_members").select("board_id, user_id, role"),
    supabase.from("profiles").select("id, name, email"),
  ]);
  const nameOf = new Map((people ?? []).map((p) => [p.id, p.name || p.email]));
  const firstName = (me.name || me.email).split(/[\s@]/)[0];

  return (
    <div className="page-inner">
      <Flash error={error} />
      <div className="page-head">
        <div>
          <p className="eyebrow">Workspace</p>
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

      {(boards ?? []).length === 0 ? (
        <div className="empty">
          <h2>No boards yet</h2>
          <p>{me.isOwner ? "Create the first board for a client or channel." : "Ask the owner to add you to a board."}</p>
          {me.isOwner && (
            <Link href="/admin/boards#new-board" className="btn btn-primary"><IconPlus size={16} /> Create board</Link>
          )}
        </div>
      ) : (
        <div className="board-grid">
          {(boards ?? []).map((b) => {
            const team = (members ?? []).filter((m) => m.board_id === b.id);
            const myRole = team.find((m) => m.user_id === me.id)?.role ?? (me.isOwner ? "admin" : "");
            return (
              <Link key={b.id} href={`/b/${b.code}`} className="board-tile" style={{ "--tile": boardBg(b.background, b.code) } as React.CSSProperties}>
                <div className="board-tile-top">
                  <span className="code">{b.code}</span>
                  {myRole && <span className="role-pill">{myRole}</span>}
                </div>
                <h2>{b.name}</h2>
                <p>{b.client_name || "No client set"}</p>
                <div className="board-tile-foot">
                  <div className="avatar-stack">
                    {team.slice(0, 4).map((m) => (
                      <Avatar key={m.user_id} name={nameOf.get(m.user_id) ?? "?"} size={24} />
                    ))}
                    {team.length > 4 && <span className="avatar-more">+{team.length - 4}</span>}
                  </div>
                </div>
              </Link>
            );
          })}
          {me.isOwner && (
            <OpenCreateBoard className="board-tile board-tile-new">
              <span className="board-tile-plus"><IconPlus size={22} /></span>
              <span>Create new board</span>
            </OpenCreateBoard>
          )}
        </div>
      )}
    </div>
  );
}
