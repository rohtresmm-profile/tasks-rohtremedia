import Link from "next/link";
import { Select } from "@/components/ui/select";
import { ROLE_OPTIONS } from "@/lib/roles";
import { notFound } from "next/navigation";
import { SecretBox } from "@/components/admin/secret-box";
import { Avatar, Flash, tint } from "@/components/brand";
import { authInfo } from "@/lib/admin-tools";
import { requireAdmin } from "@/lib/auth";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { supabaseServer } from "@/lib/supabase/server";
import {
  addMember, deletePerson, reactivatePerson, removeMember, setAdmin, setFeatureAccess, setTempPassword, suspendPerson, updatePerson,
} from "../../actions";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata = { title: "Person · Admin" };
type Params = Promise<{ id: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function PersonPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const me = await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await supabaseServer();

  const [{ data: person }, { data: boards }, { data: memberships }, auth] = await Promise.all([
    supabase.from("profiles").select("id, name, email, is_owner, suspended_at, created_at, ai_access, dub_access").eq("id", id).maybeSingle(),
    supabase.from("boards").select("id, name, code, archived_at").order("name"),
    supabase.from("board_members").select("board_id, role, added_at").eq("user_id", id),
    authInfo(),
  ]);
  if (!person) notFound();

  const self = person.id === me.id;
  const info = auth.get(person.id);
  const back = `/admin/users/${person.id}`;
  const boardById = new Map((boards ?? []).map((b) => [b.id, b]));
  const onBoards = (memberships ?? []).filter((m) => boardById.has(m.board_id));
  const freeBoards = (boards ?? []).filter((b) => !b.archived_at && !onBoards.some((m) => m.board_id === b.id));

  return (
    <>
      <Flash ok={typeof sp.ok === "string" ? sp.ok : ""} error={typeof sp.error === "string" ? sp.error : ""} />
      <Link href="/admin/users" className="back-link">← All people</Link>

      <section className="panel person-head">
        <Avatar name={person.name || person.email} size={56} />
        <div className="person-head-text">
          <h2>{person.name || "No name yet"} {self && <span className="muted-sm">(you)</span>}</h2>
          <p className="muted-sm">{person.email}</p>
          <div className="pill-row">
            {person.is_owner ? <span className="role-pill role-pill-dark">Admin</span> : <span className="role-pill role-client">Member</span>}
            {person.suspended_at ? <span className="status status-bad">Suspended {fmtAgo(person.suspended_at)}</span> : <span className="status status-ok">Active</span>}
          </div>
        </div>
        <dl className="facts">
          <div><dt>Last sign-in</dt><dd>{fmtAgo(info?.lastSignIn)}</dd></div>
          <div><dt>Joined</dt><dd>{fmtDateTime(person.created_at)}</dd></div>
          <div><dt>Boards</dt><dd>{person.is_owner ? "All (admin)" : onBoards.length}</dd></div>
        </dl>
      </section>

      <SecretBox />

      <div className="two-col person-cols">
        <div className="stack-col">
          <section className="panel">
            <header className="panel-head"><h2>Details</h2><p>Name shown on boards, and the email they sign in with.</p></header>
            <form action={updatePerson} className="form">
              <input type="hidden" name="user_id" value={person.id} />
              <label className="field"><span>Name</span><input name="name" defaultValue={person.name} maxLength={80} required /></label>
              <label className="field"><span>Email (sign-in)</span><input name="email" type="email" defaultValue={person.email} required /></label>
              <div className="form-actions"><SubmitButton className="btn btn-primary">Save details</SubmitButton></div>
            </form>
          </section>

          <section className="panel">
            <header className="panel-head">
              <h2>Board access</h2>
              <p>{person.is_owner ? "Admins can open every board. You can still add them to boards so they show up as members." : "They only see the boards listed here."}</p>
            </header>
            {onBoards.length === 0 ? (
              <p className="muted-sm">Not on any board yet.</p>
            ) : (
              <ul className="people people-flat">
                {onBoards.map((m) => {
                  const b = boardById.get(m.board_id)!;
                  return (
                    <li key={m.board_id}>
                      <span className="board-chip" style={{ background: tint(b.code) }}>{b.code.slice(0, 2)}</span>
                      <div className="people-text">
                        <strong>{b.name}{b.archived_at ? " (archived)" : ""}</strong>
                        <span>{b.code}</span>
                      </div>
                      <form action={addMember} className="role-form">
                        <input type="hidden" name="board_id" value={b.id} />
                        <input type="hidden" name="user_id" value={person.id} />
                        <input type="hidden" name="back" value={back} />
                        <Select name="role" defaultValue={m.role} ariaLabel={`Role on ${b.name}`} options={ROLE_OPTIONS} size="sm" />
                        <SubmitButton className="btn btn-light btn-sm">Save</SubmitButton>
                      </form>
                      <form action={removeMember}>
                        <input type="hidden" name="board_id" value={b.id} />
                        <input type="hidden" name="user_id" value={person.id} />
                        <input type="hidden" name="back" value={back} />
                        <SubmitButton className="btn btn-light btn-sm adm-remove">Remove</SubmitButton>
                      </form>
                    </li>
                  );
                })}
              </ul>
            )}
            {freeBoards.length > 0 && (
              <form action={addMember} className="inline-form inline-form-flat">
                <input type="hidden" name="user_id" value={person.id} />
                <input type="hidden" name="back" value={back} />
                <Select name="board_id" placeholder="Add to a board…" ariaLabel="Board" className="rt-grow"
                  options={freeBoards.map((b) => ({ value: b.id, label: b.name, hint: b.code }))} />
                <Select name="role" defaultValue="editor" ariaLabel="Role" options={ROLE_OPTIONS} />
                <SubmitButton className="btn btn-primary">Add</SubmitButton>
              </form>
            )}
            <p className="hint">Manager: runs the board and adds editors and clients. Editor: works on cards. Client: views and approves.</p>
          </section>
        </div>

        <div className="stack-col">
          <section className="panel">
            <header className="panel-head">
              <h2>Feature access</h2>
              <p>Everyone can use boards for their own work. AI features cost money per use, so they stay off until you switch them on for a person.</p>
            </header>
            {person.is_owner ? (
              <p className="muted-sm">Admins always have every feature.</p>
            ) : (
              <ul className="fa-list">
                {([
                  ["ai", "AI writing", "Generate titles and descriptions from the thumbnails and the script.", person.ai_access],
                  ["dub", "AI dubbing", "Dub published videos into other languages (coming soon).", person.dub_access],
                ] as const).map(([key, name, note, on]) => (
                  <li key={key} className="fa-row">
                    <span className="fa-text"><b>{name}</b><small>{note}</small></span>
                    <form action={setFeatureAccess}>
                      <input type="hidden" name="user_id" value={person.id} />
                      <input type="hidden" name="feature" value={key} />
                      <input type="hidden" name="on" value={on ? "0" : "1"} />
                      <SubmitButton className={`fa-switch${on ? " is-on" : ""}`} aria-pressed={on} aria-label={`${name}: ${on ? "on, switch off" : "off, switch on"}`}
                        disabled={Boolean(person.suspended_at)}>
                        <i aria-hidden="true" /><span>{on ? "On" : "Off"}</span>
                      </SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel">
            <header className="panel-head"><h2>Account</h2><p>Sign-in help and access for this login.</p></header>
            <ul className="acct-list">
              <li className="acct-row">
                <span className="acct-text"><b>Password</b><small>Forgot their password? Make a temporary one, send it privately, and they change it after signing in.</small></span>
                <form action={setTempPassword}>
                <input type="hidden" name="user_id" value={person.id} />
                <SubmitButton className="btn btn-light">Make a temporary password</SubmitButton>
                </form>
              </li>
              {!self && (
                <li className="acct-row">
                  <span className="acct-text">
                    <b>{person.suspended_at ? "Suspended" : "Suspend"}</b>
                    <small>{person.suspended_at
                      ? "They cannot sign in or see any board. Their boards, cards and history are kept."
                      : "Blocks sign-in and all board access at once, without deleting anything. You can undo it."}</small>
                  </span>
                  {person.suspended_at ? (
                  <form action={reactivatePerson}>
                  <input type="hidden" name="user_id" value={person.id} />
                  <SubmitButton className="btn btn-primary">Reactivate</SubmitButton>
                  </form>
                  ) : person.is_owner ? (
                  <p className="muted-sm">Remove admin rights first to suspend an admin.</p>
                  ) : (
                  <form action={suspendPerson}>
                  <input type="hidden" name="user_id" value={person.id} />
                  <SubmitButton className="btn btn-light adm-archive">Suspend</SubmitButton>
                  </form>
                  )}
                </li>
              )}
              {!self && (
                <li className="acct-row">
                  <span className="acct-text"><b>Admin rights</b><small>Admins see every board and can use this panel. Keep this to very few people.</small></span>
                  <form action={setAdmin}>
                  <input type="hidden" name="user_id" value={person.id} />
                  <input type="hidden" name="admin" value={person.is_owner ? "0" : "1"} />
                  <SubmitButton className="btn btn-light" disabled={Boolean(person.suspended_at)}>
                  {person.is_owner ? "Remove admin rights" : "Make admin"}
                  </SubmitButton>
                  </form>
                </li>
              )}
            </ul>
          </section>
          {self && <p className="muted-sm pad">This is you. You cannot suspend, demote or delete your own login here.</p>}
        </div>
      </div>

      {!self && !person.is_owner && (
        <section className="panel danger person-danger">
          <header className="panel-head">
            <h2>Delete login</h2>
            <p>Removes the login and all their board access for good. Cards they made stay. This cannot be undone; suspending is usually enough.</p>
          </header>
          <form action={deletePerson} className="form">
          <input type="hidden" name="user_id" value={person.id} />
          <label className="field">
          <span>Type <b>{person.email}</b> to confirm</span>
          <input name="confirm" autoComplete="off" required />
          </label>
          <div className="form-actions"><SubmitButton className="btn btn-danger">Delete login</SubmitButton></div>
          </form>
        </section>
      )}
    </>
  );
}
