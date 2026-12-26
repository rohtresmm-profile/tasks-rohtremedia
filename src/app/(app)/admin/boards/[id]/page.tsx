import Link from "next/link";
import { Crumbs } from "@/components/ui/crumbs";
import { Select } from "@/components/ui/core/select";
import { ROLE_OPTIONS } from "@/lib/roles";
import { notFound } from "next/navigation";
import { Avatar, Flash, tint } from "@/components/brand";
import { requireAdmin } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { supabaseServer } from "@/lib/supabase/server";
import { addMember, removeMember, setBoardArchived, updateBoard } from "../../actions";
import { Group, Setting } from "@/components/ui/core/setting";
import { Submit } from "@/components/ui/core/submit";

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

      <div className="ad-stack">
        <section className="ad-box ad-pad ad-who">
          <span className="ad-board" style={{ background: tint(board.code) }} aria-hidden="true">{board.code.slice(0, 3)}</span>
          <div className="ad-who-text">
            <h2>{board.name}</h2>
            <p>{board.code}{board.client_name ? ` · ${board.client_name}` : ""} <span className="ui-tag" data-tone={board.archived_at ? "bad" : "ok"}>{board.archived_at ? "Archived" : "Active"}</span></p>
          </div>
          <dl className="ad-facts">
            <div><dt>People</dt><dd>{list.length}</dd></div>
            <div><dt>Finished cards deleted after</dt><dd>{board.card_retention_days} days</dd></div>
            <div><dt>Created</dt><dd>{fmtDateTime(board.created_at)}</dd></div>
          </dl>
        </section>

        <Group title="People on this board" count={list.length} text="Managers run the board and can add editors and clients themselves.">
          <ul className="ad-box">
            {list.length === 0 && <Setting as="li" title="Nobody yet" />}
            {list.map((m) => {
              const p = byId.get(m.user_id)!;
              return (
                <Setting key={m.user_id} as="li" media={<Avatar name={p.name || p.email} size={32} />}
                  title={<Link href={`/admin/users/${p.id}`}>{p.name || p.email}</Link>} text={`${p.email}${p.suspended_at ? " · suspended" : ""}`}>
                  <div className="ad-ctl">
                    <form action={addMember}>
                      <input type="hidden" name="board_id" value={board.id} />
                      <input type="hidden" name="user_id" value={p.id} />
                      <input type="hidden" name="back" value={back} />
                      <Select name="role" defaultValue={m.role} ariaLabel={`Role of ${p.name || p.email}`} options={ROLE_OPTIONS} size="sm" />
                      <Submit kind="secondary" size="sm">Save</Submit>
                    </form>
                    <form action={removeMember}>
                      <input type="hidden" name="board_id" value={board.id} />
                      <input type="hidden" name="user_id" value={p.id} />
                      <input type="hidden" name="back" value={back} />
                      <Submit kind="secondary" size="sm" risky>Remove</Submit>
                    </form>
                  </div>
                </Setting>
              );
            })}
            {free.length > 0 && (
              <li className="ad-set">
                <form action={addMember} className="ad-ctl" data-grow="">
                  <input type="hidden" name="board_id" value={board.id} />
                  <input type="hidden" name="back" value={back} />
                  <Select name="user_id" placeholder="Add a person…" ariaLabel="Person" className="ad-grow" size="sm"
                    options={free.map((p) => ({ value: p.id, label: p.name || p.email, hint: p.is_owner ? "Admin" : p.email }))} />
                  <Select name="role" defaultValue="editor" ariaLabel="Role" options={ROLE_OPTIONS} size="sm" />
                  <Submit size="sm">Add</Submit>
                </form>
              </li>
            )}
          </ul>
        </Group>

        <Group title="Board details" text={`The code (${board.code}) is part of every card number, so it cannot be changed.`}>
          <form action={updateBoard} className="ad-box">
            <input type="hidden" name="board_id" value={board.id} />
            <Setting as="label" title="Board name"><input className="ui-input ad-input" name="name" defaultValue={board.name} maxLength={80} required /></Setting>
            <Setting as="label" title="Client"><input className="ui-input ad-input" name="client_name" defaultValue={board.client_name} maxLength={120} /></Setting>
            <div className="ad-set" data-end=""><Submit size="md">Save board</Submit></div>
          </form>
        </Group>

        <div className="ad-box">
          <Setting title={board.archived_at ? "Restore board" : "Archive board"} text={board.archived_at
            ? `Archived ${fmtDateTime(board.archived_at)}. Restoring shows it to its members again.`
            : "Hides the board from everyone's list. Nothing is deleted and you can restore it any time."}>
            <form action={setBoardArchived}>
              <input type="hidden" name="board_id" value={board.id} />
              <input type="hidden" name="archive" value={board.archived_at ? "0" : "1"} />
              <Submit size="md" kind={board.archived_at ? "primary" : "secondary"} risky={!board.archived_at}>{board.archived_at ? "Restore board" : "Archive board"}</Submit>
            </form>
          </Setting>
        </div>
      </div>
    </>
  );
}
