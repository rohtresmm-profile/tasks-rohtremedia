import Link from "next/link";
import { Flash, tint } from "@/components/brand";
import { IconChevron, IconPlus } from "@/components/icons";
import { requireAdmin } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { supabaseServer } from "@/lib/supabase/server";
import { createBoard } from "../actions";
import { DeleteBoardButton } from "@/components/admin/delete-board-button";
import { Group, Setting } from "@/components/ui/core/setting";
import { Submit } from "@/components/ui/core/submit";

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
    <div className="ad-box ad-scroll">
      <table className="ad-table">
        <thead>
          <tr><th>Board</th><th>Client</th><th>Managers</th><th>People</th><th>Created</th><th aria-label="Delete" /><th aria-label="Open" /></tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.id} data-link="">
              <td>
                <Link href={`/admin/boards/${b.id}`} className="ad-cell" transitionTypes={["nav-forward"]}>
                  <span className="ad-board" style={{ background: tint(b.code) }} aria-hidden="true">{b.code.slice(0, 2)}</span>
                  <span><b>{b.name}</b><small>{b.code}</small></span>
                </Link>
              </td>
              <td>{b.client_name || "—"}</td>
              <td>{count(b.id, "manager") || <span className="ui-tag" data-tone="bad">None</span>}</td>
              <td>{count(b.id)}</td>
              <td>{fmtDate(b.created_at)}</td>
              <td data-end="" data-over=""><DeleteBoardButton boardId={b.id} code={b.code} name={b.name} /></td>
              <td data-end=""><span className="ad-go"><IconChevron size={16} /></span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <Flash ok={typeof sp.ok === "string" ? sp.ok : ""} error={typeof sp.error === "string" ? sp.error : ""} />
      <div className="ad-stack">
        <Group title="Active boards" count={live.length} text="Open a board to rename it, manage who works on it, or archive it. Delete removes it for good, with everything on it.">
          {live.length === 0 ? <div className="ad-box"><p className="ad-none">No boards yet. Create the first one.</p></div> : table(live)}
        </Group>

        <Group id="new-board" title="Create a board" text="One board per client or channel. The code starts every card number, like TFV-042, and cannot be changed later.">
          <form action={createBoard} className="ad-box">
            <Setting as="label" title="Board name"><input className="ui-input ad-input" name="name" maxLength={80} required placeholder="TFV Gaming" /></Setting>
            <Setting as="label" title="Code"><input className="ui-input ad-input upper" name="code" maxLength={6} required placeholder="TFV" /></Setting>
            <Setting as="label" title="Client (optional)"><input className="ui-input ad-input" name="client_name" maxLength={120} /></Setting>
            <div className="ad-set" data-end=""><Submit size="md" icon={<IconPlus size={16} />}>Create board</Submit></div>
          </form>
        </Group>

        {archived.length > 0 && (
          <Group title="Archived" count={archived.length} text="Hidden from everyone's board list. Open one to restore it.">{table(archived)}</Group>
        )}
      </div>
    </>
  );
}
