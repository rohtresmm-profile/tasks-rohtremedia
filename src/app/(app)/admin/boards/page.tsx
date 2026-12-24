import Link from "next/link";
import { Flash, tint } from "@/components/brand";
import { IconChevron, IconPlus } from "@/components/icons";
import { requireAdmin } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { supabaseServer } from "@/lib/supabase/server";
import { createBoard } from "../actions";
import { DeleteBoardButton } from "@/components/admin/delete-board-button";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata = { title: "Boards · Admin" };
type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminBoards({ searchParams }: { searchParams: Search }) {
  await requireAdmin();
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const [{ data: boards }, { data: members }] = await Promise.all([
    supabase.from("boards").select("id, name, code, client_name, created_at, archived_at").order("name"),
    supabase.from("board_members").select("board_id, role"),
  ]);
  const live = (boards ?? []).filter((b) => !b.archived_at);
  const archived = (boards ?? []).filter((b) => b.archived_at);
  const count = (id: string, role?: string) => (members ?? []).filter((m) => m.board_id === id && (!role || m.role === role)).length;

  const table = (rows: typeof live) => (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr><th>Board</th><th>Client</th><th>Managers</th><th>People</th><th>Created</th><th aria-label="Delete" /><th aria-label="Open" /></tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.id} className="row-link">
              <td>
                <Link href={`/admin/boards/${b.id}`} className="person-cell" transitionTypes={["nav-forward"]}>
                  <span className="board-chip board-chip-lg" style={{ background: tint(b.code) }}>{b.code.slice(0, 2)}</span>
                  <span><strong>{b.name}</strong><em>{b.code}</em></span>
                </Link>
              </td>
              <td className="cell-text">{b.client_name || "—"}</td>
              <td className="cell-text">{count(b.id, "manager") || <span className="status status-bad">None</span>}</td>
              <td className="cell-text">{count(b.id)}</td>
              <td className="cell-text">{fmtDate(b.created_at)}</td>
              <td className="cell-actions"><DeleteBoardButton boardId={b.id} code={b.code} name={b.name} /></td>
              <td className="cell-go"><IconChevron size={16} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <Flash ok={typeof sp.ok === "string" ? sp.ok : ""} error={typeof sp.error === "string" ? sp.error : ""} />
      <div className="two-col two-col-wide">
        <section className="panel">
          <header className="panel-head">
            <h2>Active boards <span className="count">{live.length}</span></h2>
            <p>Open a board to rename it, manage who works on it, or archive it. Delete removes it for good, with everything on it.</p>
          </header>
          {live.length === 0 ? <p className="muted-sm">No boards yet. Create the first one.</p> : table(live)}
        </section>

        <section className="panel" id="new-board">
          <header className="panel-head">
            <h2>Create a board</h2>
            <p>One board per client or channel. The code starts every card number, like TFV-042, and cannot be changed later.</p>
          </header>
          <form action={createBoard} className="form">
            <label className="field"><span>Board name</span><input name="name" maxLength={80} required placeholder="TFV Gaming" /></label>
            <div className="form-grid">
              <label className="field"><span>Code</span><input name="code" maxLength={6} required placeholder="TFV" className="upper" /></label>
              <label className="field"><span>Client (optional)</span><input name="client_name" maxLength={120} /></label>
            </div>
            <div className="form-actions"><SubmitButton className="btn btn-primary"><IconPlus size={16} /> Create board</SubmitButton></div>
          </form>
        </section>
      </div>

      {archived.length > 0 && (
        <section className="panel">
          <header className="panel-head">
            <h2>Archived <span className="count">{archived.length}</span></h2>
            <p>Hidden from everyone&apos;s board list. Open one to restore it.</p>
          </header>
          {table(archived)}
        </section>
      )}
    </>
  );
}
