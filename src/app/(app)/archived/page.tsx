// Archived: one place for everything archived on the boards you can open.
// Archived cards and lists are deleted for good 15 days after archiving (the
// 15-day rule); closed boards are only hidden, never deleted on their own.
// Row-level security decides what this person sees and may restore.
import { ArchivedView, type ArchivedBoard, type ArchivedCard, type ArchivedList } from "@/components/archived-view";
import { requireMe } from "@/lib/auth";
import { cardCode } from "@/lib/card-code";
import { listExpiresAt } from "@/lib/expiry";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Archived" };

export default async function ArchivedPage() {
  const me = await requireMe();
  const supabase = await supabaseServer();
  const [{ data: cards }, { data: lists }, { data: boards }, { data: roles }] = await Promise.all([
    supabase.from("cards").select("id, number, title_a, archived_at, expires_at, board_id, boards(code, name)")
      .not("archived_at", "is", null).order("archived_at", { ascending: false }).limit(500),
    supabase.from("lists").select("id, name, archived_at, board_id, boards(code, name)")
      .not("archived_at", "is", null).order("archived_at", { ascending: false }).limit(200),
    supabase.from("boards").select("id, code, name, archived_at").not("archived_at", "is", null).order("archived_at", { ascending: false }),
    supabase.from("board_members").select("board_id, role").eq("user_id", me.id),
  ]);
  const role = new Map((roles ?? []).map((r) => [r.board_id, r.role]));
  const canEdit = (boardId: string) => me.isOwner || role.get(boardId) === "manager" || role.get(boardId) === "editor";
  const canManage = (boardId: string) => me.isOwner || role.get(boardId) === "manager";
  const b = (x: unknown) => (x as { code: string; name: string } | null) ?? { code: "", name: "" };

  const cardRows: ArchivedCard[] = (cards ?? []).map((c) => ({
    id: c.id, code: cardCode(b(c.boards).code, c.number), number: c.number, title: c.title_a ?? "Untitled",
    boardCode: b(c.boards).code, boardName: b(c.boards).name, archivedAt: c.archived_at!, expiresAt: c.expires_at,
    canRestore: canEdit(c.board_id), canDelete: canManage(c.board_id),
  }));
  const listRows: ArchivedList[] = (lists ?? []).map((l) => ({
    id: l.id, name: l.name, boardCode: b(l.boards).code, boardName: b(l.boards).name, archivedAt: l.archived_at!,
    expiresAt: listExpiresAt(l.archived_at!), canRestore: canManage(l.board_id), canDelete: canManage(l.board_id),
  }));
  const boardRows: ArchivedBoard[] = (boards ?? []).map((x) => ({
    id: x.id, code: x.code, name: x.name, closedAt: x.archived_at!, canReopen: canManage(x.id),
  }));

  return (
    <div className="page-inner">
      <div className="page-head">
        <div>
          <p className="eyebrow">Workspace</p>
          <h1>Archived</h1>
          <p className="lede">Archived cards and lists from every board you can open. They are deleted for good 15 days after archiving; restore them before then to keep them, or delete them now. Deleting removes them from the database and their files from storage.</p>
        </div>
      </div>
      <ArchivedView cards={cardRows} lists={listRows} boards={boardRows} />
    </div>
  );
}
