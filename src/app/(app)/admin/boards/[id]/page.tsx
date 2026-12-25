import Link from "next/link";
import { Crumbs } from "@/components/ui/crumbs";
import { Select } from "@/components/ui/select";
import { ROLE_OPTIONS } from "@/lib/roles";
import { notFound } from "next/navigation";
import { Avatar, Flash, tint } from "@/components/brand";
import { requireAdmin } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { supabaseServer } from "@/lib/supabase/server";
import { addMember, removeMember, setBoardArchived, updateBoard } from "../../actions";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata = { title: "Board · Admin" };
type Params = Promise<{ id: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminBoard({ params, searchParams }: { params: Params; searchParams: Search }) {
  await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await supabaseServer();
  const [{ data: board }, { data: members }, { data: people }] = await Promise.all([
    supabase.from("boards").select("id, name, code, client_name, created_at, archived_at, card_retention_days").eq("id", id).maybeSingle(),
    supabase.from("board_members").select("user_id, role, added_at").eq("board_id", id),
    supabase.from("profiles").select("id, name, email, is_owner, suspended_at").order("name"),
  ]);
  if (!board) notFound();

  const back = `/admin/boards/${board.id}`;
  const byId = new Map((people ?? []).map((p) => [p.id, p]));
  const list = (members ?? []).filter((m) => byId.has(m.user_id));
  const order = { manager: 0, editor: 1, client: 2 } as const;
  list.sort((a, b) => order[a.role] - order[b.role]);
  const free = (people ?? []).filter((p) => !p.suspended_at && !list.some((m) => m.user_id === p.id));

  return (
    <>
      <Flash ok={typeof sp.ok === "string" ? sp.ok : ""} error={typeof sp.error === "string" ? sp.error : ""} />
      <Crumbs href="/admin/boards" parent="Boards" current={board.name} />

      <section className="panel person-head">
        <span className="board-chip board-chip-xl" style={{ background: tint(board.code) }}>{board.code.slice(0, 3)}</span>
        <div className="person-head-text">
          <h2>{board.name}</h2>
          <p className="muted-sm">{board.code}{board.client_name ? ` · ${board.client_name}` : ""}</p>
          <div className="pill-row">
            {board.archived_at ? <span className="status status-bad">Archived</span> : <span className="status status-ok">Active</span>}
          </div>
        </div>
        <dl className="facts">
          <div><dt>People</dt><dd>{list.length}</dd></div>
          <div><dt>Finished cards deleted after</dt><dd>{board.card_retention_days} days</dd></div>
          <div><dt>Created</dt><dd>{fmtDateTime(board.created_at)}</dd></div>
        </dl>
      </section>

      <div className="two-col">
        <section className="panel">
          <header className="panel-head">
            <h2>People on this board <span className="count">{list.length}</span></h2>
            <p>Managers run the board and can add editors and clients themselves.</p>
          </header>
          {list.length === 0 ? (
            <p className="muted-sm">Nobody yet.</p>
          ) : (
            <ul className="people people-flat">
              {list.map((m) => {
                const p = byId.get(m.user_id)!;
                return (
                  <li key={m.user_id}>
                    <Avatar name={p.name || p.email} size={30} />
                    <div className="people-text">
                      <Link href={`/admin/users/${p.id}`}><strong>{p.name || p.email}</strong></Link>
                      <span>{p.email}{p.suspended_at ? " · suspended" : ""}</span>
                    </div>
                    <form action={addMember} className="role-form">
                      <input type="hidden" name="board_id" value={board.id} />
                      <input type="hidden" name="user_id" value={p.id} />
                      <input type="hidden" name="back" value={back} />
                      <Select name="role" defaultValue={m.role} ariaLabel={`Role of ${p.name || p.email}`} options={ROLE_OPTIONS} size="sm" />
                      <SubmitButton className="btn btn-light btn-sm">Save</SubmitButton>
                    </form>
                    <form action={removeMember}>
                      <input type="hidden" name="board_id" value={board.id} />
                      <input type="hidden" name="user_id" value={p.id} />
                      <input type="hidden" name="back" value={back} />
                      <SubmitButton className="btn btn-light btn-sm adm-remove">Remove</SubmitButton>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
          {free.length > 0 && (
            <form action={addMember} className="inline-form inline-form-flat">
              <input type="hidden" name="board_id" value={board.id} />
              <input type="hidden" name="back" value={back} />
              <Select name="user_id" placeholder="Add a person…" ariaLabel="Person" className="rt-grow"
                options={free.map((p) => ({ value: p.id, label: p.name || p.email, hint: p.is_owner ? "Admin" : p.email }))} />
              <Select name="role" defaultValue="editor" ariaLabel="Role" options={ROLE_OPTIONS} />
              <SubmitButton className="btn btn-primary">Add</SubmitButton>
            </form>
          )}
        </section>

        <div className="stack-col">
          <section className="panel">
            <header className="panel-head"><h2>Board details</h2><p>The code ({board.code}) is part of every card number, so it cannot be changed.</p></header>
            <form action={updateBoard} className="form">
              <input type="hidden" name="board_id" value={board.id} />
              <label className="field"><span>Board name</span><input name="name" defaultValue={board.name} maxLength={80} required /></label>
              <label className="field"><span>Client</span><input name="client_name" defaultValue={board.client_name} maxLength={120} /></label>
              <div className="form-actions"><SubmitButton className="btn btn-primary">Save board</SubmitButton></div>
            </form>
          </section>

          <section className={`panel${board.archived_at ? "" : " danger"}`}>
            <header className="panel-head">
              <h2>{board.archived_at ? "Restore board" : "Archive board"}</h2>
              <p>{board.archived_at
                ? `Archived ${fmtDateTime(board.archived_at)}. Restoring shows it to its members again.`
                : "Hides the board from everyone's list. Nothing is deleted and you can restore it any time."}</p>
            </header>
            <form action={setBoardArchived}>
              <input type="hidden" name="board_id" value={board.id} />
              <input type="hidden" name="archive" value={board.archived_at ? "0" : "1"} />
              <SubmitButton className={board.archived_at ? "btn btn-primary" : "btn btn-light adm-archive"}>
                {board.archived_at ? "Restore board" : "Archive board"}
              </SubmitButton>
            </form>
          </section>
        </div>
      </div>
    </>
  );
}
