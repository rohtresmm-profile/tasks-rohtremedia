import Link from "next/link";
import { OpenCreateBoard } from "@/components/shell/open-create-board";
import { Avatar, Flash, LogoMark } from "@/components/brand";
import { BoardStar } from "@/components/board/board-star";
import { boardBgThumb } from "@/lib/board-bg";
import { IconArrowRight, IconBoards, IconClock, IconGridView, IconPeople, IconPlus, IconShield, IconStar } from "@/components/icons";
import { TEMPLATE_CATEGORIES, TEMPLATES } from "@/lib/templates";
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
  const all = boards ?? [];
  const byId = new Map(all.map((b) => [b.id, b]));
  const starredIds = new Set((stars ?? []).map((s) => s.board_id));
  const starred = (stars ?? []).map((s) => byId.get(s.board_id)).filter((b): b is (typeof all)[number] => Boolean(b));
  const recent = (visits ?? []).map((v) => byId.get(v.board_id)).filter((b): b is (typeof all)[number] => Boolean(b)).slice(0, RECENT);

  const tile = (b: (typeof all)[number], where: string) => {
    const team = (members ?? []).filter((m) => m.board_id === b.id);
    const myRole = team.find((m) => m.user_id === me.id)?.role ?? (me.isOwner ? "admin" : "");
    const on = starredIds.has(b.id);
    return (
      <div key={`${where}-${b.id}`} className="bh-wrap">
        <Link href={`/b/${b.code}`} className="bh-tile">
          <span className="bh-cover" style={{ background: boardBgThumb(b.background, b.code) }} aria-hidden="true">
            <span className="bh-code">{b.code}</span>
          </span>
          <span className="bh-body">
            <b className="bh-name">{b.name}</b>
            <span className="bh-meta">
              <span className="bh-sub">{b.client_name || (myRole ? myRole[0].toUpperCase() + myRole.slice(1) : "Board")}</span>
              {team.length > 0 && (
                <span className="avatar-stack bh-people">
                  {team.slice(0, 3).map((m) => <Avatar key={m.user_id} name={nameOf.get(m.user_id) ?? "?"} size={22} />)}
                  {team.length > 3 && <span className="avatar-more">+{team.length - 3}</span>}
                </span>
              )}
            </span>
          </span>
        </Link>
        <span className={`bh-star${on ? " is-on" : ""}`}>
          <BoardStar key={String(on)} boardId={b.id} starred={on} />
        </span>
      </div>
    );
  };

  // Every invited person can create boards for their own work (owner, 2026-12-17).
  const newTile = (
    <OpenCreateBoard className="bh-tile bh-new">
      <span className="bh-new-plus"><IconPlus size={20} /></span>
      <span>Create new board</span>
    </OpenCreateBoard>
  );

  return (
    <div className="page-inner bh-page">
      <Flash error={error} />
      {all.length === 0 ? (
        <div className="empty">
          <h2>No boards yet</h2>
          <p>{me.isOwner ? "Create the first board for a client or channel." : "Create a board for your own work, or ask an admin to add you to a team board."}</p>
          <OpenCreateBoard className="btn btn-primary"><IconPlus size={16} /> Create board</OpenCreateBoard>
        </div>
      ) : (
        <>
          {starred.length > 0 && (
            <section className="bh-section">
              <h2 className="bh-head"><IconStar size={20} /> Starred boards</h2>
              <div className="bh-grid">{starred.map((b) => tile(b, "star"))}</div>
            </section>
          )}

          {recent.length > 0 && (
            <section className="bh-section">
              <h2 className="bh-head"><IconClock size={20} /> Recently viewed</h2>
              <div className="bh-grid">{recent.map((b) => tile(b, "recent"))}</div>
            </section>
          )}

          <section className="bh-section">
            <p className="bh-eyebrow">Your workspace</p>
            <div className="bh-ws">
              <span className="bh-ws-name"><LogoMark size={34} />
                <span><b>RohTre Media</b><small>{all.length} {all.length === 1 ? "board" : "boards"}</small></span>
              </span>
              {me.isOwner && (
                <span className="bh-ws-links">
                  <Link href="/admin/boards" className="btn btn-light btn-sm"><IconBoards size={15} /> Manage boards</Link>
                  <Link href="/admin/users" className="btn btn-light btn-sm"><IconPeople size={15} /> Members</Link>
                  <Link href="/admin" className="btn btn-light btn-sm"><IconShield size={15} /> Admin panel</Link>
                </span>
              )}
            </div>
            <div className="bh-grid">
              {all.map((b) => tile(b, "all"))}
              {newTile}
            </div>
          </section>
        </>
      )}

      {/* Templates (2026-12-16): a few featured ones, the full gallery is at /templates */}
      <section className="bh-section">
        <div className="tg-sec-row">
          <h2 className="bh-head"><IconGridView size={20} /> Templates</h2>
          <Link href="/templates" className="btn btn-light btn-sm">Browse all {TEMPLATES.length} templates <IconArrowRight size={14} /></Link>
        </div>
        <div className="bh-tpl-grid">
          {TEMPLATES.filter((t) => t.featured).slice(0, 4).map((t) => (
            <Link key={t.id} href={`/templates?c=${t.category}`} className="tg-card">
              <span className="tg-card-img" style={{ background: boardBgThumb(t.cover, t.id) }}>
                <span className="tg-card-mark"><LogoMark size={26} /></span>
              </span>
              <span className="tg-card-body">
                <b>{t.name}</b>
                <small>{TEMPLATE_CATEGORIES.find((c) => c.id === t.category)?.name}</small>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
