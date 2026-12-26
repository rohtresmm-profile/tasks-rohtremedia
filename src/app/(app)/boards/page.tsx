import Link from "next/link";
import { CreateBoardButton, OpenCreateBoard } from "@/components/shell/open-create-board";
import { Avatar, Flash, LogoMark } from "@/components/brand";
import { BoardStar } from "@/components/board/board-star";
import { Button } from "@/components/ui/core/button";
import { boardBgThumb } from "@/lib/board-bg";
import { IconArrowRight, IconBoards, IconClock, IconGridView, IconPeople, IconPlus, IconShield, IconStar } from "@/components/icons";
import { TEMPLATE_CATEGORIES, TEMPLATES } from "@/lib/templates";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { currentWorkspace } from "@/lib/workspace";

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

  const [{ data: boards }, { data: members }, { data: people }, { data: stars }, { data: visits }, ws] = await Promise.all([
    supabase.from("boards").select("id, name, code, client_name, background, workspace_id").is("archived_at", null).order("name"),
    supabase.from("board_members").select("board_id, user_id, role"),
    supabase.from("profiles").select("id, name, email"),
    supabase.from("board_stars").select("board_id, created_at").eq("user_id", me.id).order("created_at"),
    supabase.from("board_visits").select("board_id, visited_at").eq("user_id", me.id).order("visited_at", { ascending: false }).limit(20),
    currentWorkspace(me.id),
  ]);
  const nameOf = new Map((people ?? []).map((p) => [p.id, p.name || p.email]));
  const every = boards ?? [];
  const byId = new Map(every.map((b) => [b.id, b]));
  // Workspaces (2026-12-17): the main grid shows the workspace you are in;
  // boards from workspaces you are not part of (shared with you) get their own row.
  const mine = new Set(ws.all.map((w) => w.id));
  const all = every.filter((b) => b.workspace_id === ws.current?.id);
  const shared = every.filter((b) => !mine.has(b.workspace_id));
  const wsName = ws.current?.name ?? "RohTre Media";
  const starredIds = new Set((stars ?? []).map((s) => s.board_id));
  const starred = (stars ?? []).map((s) => byId.get(s.board_id)).filter((b): b is (typeof every)[number] => Boolean(b));
  const recent = (visits ?? []).map((v) => byId.get(v.board_id)).filter((b): b is (typeof every)[number] => Boolean(b)).slice(0, RECENT);

  const tile = (b: (typeof every)[number], where: string) => {
    const team = (members ?? []).filter((m) => m.board_id === b.id);
    const myRole = team.find((m) => m.user_id === me.id)?.role ?? (me.isOwner ? "admin" : "");
    const on = starredIds.has(b.id);
    return (
      <div key={`${where}-${b.id}`} className="pg-tile">
        <Link href={`/b/${b.code}`}>
          <span className="pg-cover" style={{ background: boardBgThumb(b.background, b.code) }} aria-hidden="true">
            <span className="pg-code">{b.code}</span>
          </span>
          <span className="pg-tile-body">
            <b title={b.name}>{b.name}</b>
            <span className="pg-tile-meta">
              <span>{b.client_name || (myRole ? myRole[0].toUpperCase() + myRole.slice(1) : "Board")}</span>
              {team.length > 0 && (
                <span className="pg-people">
                  {team.slice(0, 3).map((m) => <Avatar key={m.user_id} name={nameOf.get(m.user_id) ?? "?"} size={24} />)}
                  {team.length > 3 && <small>+{team.length - 3}</small>}
                </span>
              )}
            </span>
          </span>
        </Link>
        <span className="pg-star"><BoardStar key={String(on)} boardId={b.id} starred={on} /></span>
      </div>
    );
  };

  // Every invited person can create boards for their own work (owner, 2026-12-17).
  const newTile = (
    <OpenCreateBoard className="pg-new"><IconPlus size={20} /><span>Create new board</span></OpenCreateBoard>
  );

  return (
    <div className="pg">
      <h1 className="sr-only">Boards</h1>
      <Flash error={error} />
      {every.length === 0 ? (
        <section className="pg-sec pg-start">
          <h2>No boards yet</h2>
          <p>{me.isOwner ? "Create the first board for a client or channel." : "Create a board for your own work, or ask an admin to add you to a team board."}</p>
          <CreateBoardButton />
        </section>
      ) : (
        <>
          {starred.length > 0 && (
            <section className="pg-sec">
              <div className="pg-sec-head"><h2><IconStar size={18} /> Starred boards</h2></div>
              <div className="pg-grid">{starred.map((b) => tile(b, "star"))}</div>
            </section>
          )}

          {recent.length > 0 && (
            <section className="pg-sec">
              <div className="pg-sec-head"><h2><IconClock size={18} /> Recently viewed</h2></div>
              <div className="pg-grid">{recent.map((b) => tile(b, "recent"))}</div>
            </section>
          )}

          <section className="pg-sec">
            <div className="pg-sec-head">
              <div className="pg-ws">
                <LogoMark size={36} />
                <div>
                  <p className="pg-over">Your workspace</p>
                  <h2>{wsName}</h2>
                  <small>{all.length} {all.length === 1 ? "board" : "boards"}</small>
                </div>
              </div>
              {me.isOwner && ws.current?.kind === "company" && (
                <div className="pg-acts">
                  <Button href="/admin/boards" size="md" icon={<IconBoards size={16} />}>Manage boards</Button>
                  <Button href="/admin/users" size="md" icon={<IconPeople size={16} />}>Members</Button>
                  <Button href="/admin" size="md" icon={<IconShield size={16} />}>Admin panel</Button>
                </div>
              )}
            </div>
            <div className="pg-grid">
              {all.map((b) => tile(b, "all"))}
              {newTile}
            </div>
          </section>

          {shared.length > 0 && (
            <section className="pg-sec">
              <div className="pg-sec-head"><h2><IconPeople size={18} /> {me.isOwner ? "Other workspaces" : "Shared with you"}</h2></div>
              <div className="pg-grid">{shared.map((b) => tile(b, "shared"))}</div>
            </section>
          )}
        </>
      )}

      {/* Templates (2026-12-16): a few featured ones, the full gallery is at /templates */}
      <section className="pg-sec">
        <div className="pg-sec-head">
          <h2><IconGridView size={18} /> Templates</h2>
          <Button href="/templates" size="md" iconEnd={<IconArrowRight size={16} />}>Browse all {TEMPLATES.length} templates</Button>
        </div>
        <div className="pg-grid">
          {TEMPLATES.filter((t) => t.featured).slice(0, 4).map((t) => (
            <Link key={t.id} href={`/templates?c=${t.category}`} className="pg-tpl">
              <span className="pg-cover" style={{ background: boardBgThumb(t.cover, t.id) }}>
                <span className="pg-tpl-mark"><LogoMark size={22} /></span>
              </span>
              <span className="pg-tpl-body">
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
