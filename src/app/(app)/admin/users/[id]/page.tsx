import { Crumbs } from "@/components/ui/crumbs";
import { Select } from "@/components/ui/select";
import { FeatureSwitch } from "./feature-switch";
import { ROLE_OPTIONS } from "@/lib/roles";
import { notFound } from "next/navigation";
import { SecretBox } from "@/components/admin/secret-box";
import { Avatar, Flash, tint } from "@/components/brand";
import { authInfo } from "@/lib/admin-tools";
import { requireAdmin } from "@/lib/auth";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { supabaseServer } from "@/lib/supabase/server";
import {
  addMember, deletePerson, reactivatePerson, removeMember, setAdmin, setTempPassword, suspendPerson, updatePerson,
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
      <Crumbs href="/admin/users" parent="People" current={person.name || person.email} />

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

      {/* One column of grouped boxes, a row per setting: text left, control
          right (OpenRouter-style settings, owner 2026-12-25). */}
      <div className="prs">
        <section className="prs-group">
          <h2 className="prs-title">Details</h2>
          <form action={updatePerson} className="prs-box">
            <input type="hidden" name="user_id" value={person.id} />
            <label className="prs-row">
              <span className="prs-text"><b>Name</b><small>Shown on boards, cards and comments.</small></span>
              <input className="prs-input" name="name" defaultValue={person.name} maxLength={80} required />
            </label>
            <label className="prs-row">
              <span className="prs-text"><b>Email</b><small>The address they sign in with.</small></span>
              <input className="prs-input" name="email" type="email" defaultValue={person.email} required />
            </label>
            <div className="prs-row prs-foot">
              <SubmitButton className="btn btn-primary" data-magnetic="">Save details</SubmitButton>
            </div>
          </form>
        </section>

        <section className="prs-group">
          <h2 className="prs-title">Feature access</h2>
          <p className="prs-sub">AI features cost money per use, so they stay off until you switch them on for a person.</p>
          <ul className="prs-box">
            {person.is_owner ? (
              <li className="prs-row"><span className="prs-text"><b>Every feature</b><small>Admins always have every feature.</small></span></li>
            ) : ([
              ["ai", "AI writing", "Generate titles and descriptions from the thumbnails and the script.", person.ai_access],
              ["dub", "AI dubbing", "Dub published videos into other languages on each board's Dubbing page.", person.dub_access],
            ] as const).map(([key, name, note, on]) => (
              <li key={key} className="prs-row">
                <span className="prs-text"><b>{name}</b><small>{note}</small></span>
                <FeatureSwitch userId={person.id} feature={key} name={name} on={on} disabled={Boolean(person.suspended_at)} />
              </li>
            ))}
          </ul>
        </section>

        <section className="prs-group">
          <h2 className="prs-title">Board access</h2>
          <p className="prs-sub">{person.is_owner
            ? "Admins can open every board. Add them to a board to show them as a member."
            : "They only see the boards listed here. Manager runs the board, Editor works on cards, Client views and approves."}</p>
          <ul className="prs-box">
            {onBoards.length === 0 && (
              <li className="prs-row"><span className="prs-text"><b>No boards yet</b><small>Add them to a board below.</small></span></li>
            )}
            {onBoards.map((m) => {
              const b = boardById.get(m.board_id)!;
              return (
                <li key={m.board_id} className="prs-row">
                  <span className="board-chip" style={{ background: tint(b.code) }}>{b.code.slice(0, 2)}</span>
                  <span className="prs-text"><b>{b.name}{b.archived_at ? " (archived)" : ""}</b><small>{b.code}</small></span>
                  <div className="prs-ctl">
                    <form action={addMember} className="prs-ctl">
                      <input type="hidden" name="board_id" value={b.id} />
                      <input type="hidden" name="user_id" value={person.id} />
                      <input type="hidden" name="back" value={back} />
                      <Select name="role" defaultValue={m.role} ariaLabel={`Role on ${b.name}`} options={ROLE_OPTIONS} size="sm" />
                      <SubmitButton className="btn btn-primary btn-sm" data-magnetic="">Save</SubmitButton>
                    </form>
                    <form action={removeMember}>
                      <input type="hidden" name="board_id" value={b.id} />
                      <input type="hidden" name="user_id" value={person.id} />
                      <input type="hidden" name="back" value={back} />
                      <SubmitButton className="btn btn-light btn-sm adm-remove" data-magnetic="">Remove</SubmitButton>
                    </form>
                  </div>
                </li>
              );
            })}
            {freeBoards.length > 0 && (
              <li className="prs-row prs-add">
                <form action={addMember} className="prs-ctl prs-grow">
                  <input type="hidden" name="user_id" value={person.id} />
                  <input type="hidden" name="back" value={back} />
                  <Select name="board_id" placeholder="Add to a board…" ariaLabel="Board" className="rt-grow" size="sm"
                    options={freeBoards.map((b) => ({ value: b.id, label: b.name, hint: b.code }))} />
                  <Select name="role" defaultValue="editor" ariaLabel="Role" options={ROLE_OPTIONS} size="sm" />
                  <SubmitButton className="btn btn-primary btn-sm" data-magnetic="">Add</SubmitButton>
                </form>
              </li>
            )}
          </ul>
        </section>

        <section className="prs-group">
          <h2 className="prs-title">Account</h2>
          <ul className="prs-box">
            <li className="prs-row">
              <span className="prs-text"><b>Password</b><small>Forgot their password? Make a temporary one, send it privately, and they change it after signing in.</small></span>
              <form action={setTempPassword}>
                <input type="hidden" name="user_id" value={person.id} />
                <SubmitButton className="btn btn-light adm-remove" data-magnetic="">Make temporary password</SubmitButton>
              </form>
            </li>
            {!self && (
              <li className="prs-row">
                <span className="prs-text">
                  <b>{person.suspended_at ? "Suspended" : "Suspend"}</b>
                  <small>{person.suspended_at
                    ? "They cannot sign in or see any board. Their boards, cards and history are kept."
                    : "Blocks sign-in and all board access at once, without deleting anything. You can undo it."}</small>
                </span>
                {person.suspended_at ? (
                  <form action={reactivatePerson}>
                    <input type="hidden" name="user_id" value={person.id} />
                    <SubmitButton className="btn btn-light adm-remove" data-magnetic="">Reactivate</SubmitButton>
                  </form>
                ) : person.is_owner ? (
                  <small className="prs-note">Remove admin rights first to suspend an admin.</small>
                ) : (
                  <form action={suspendPerson}>
                    <input type="hidden" name="user_id" value={person.id} />
                    <SubmitButton className="btn btn-light adm-remove" data-magnetic="">Suspend</SubmitButton>
                  </form>
                )}
              </li>
            )}
            {!self && (
              <li className="prs-row">
                <span className="prs-text"><b>Admin rights</b><small>Admins see every board and can use this panel. Keep this to very few people.</small></span>
                <form action={setAdmin}>
                  <input type="hidden" name="user_id" value={person.id} />
                  <input type="hidden" name="admin" value={person.is_owner ? "0" : "1"} />
                  <SubmitButton className="btn btn-light adm-remove" data-magnetic="" disabled={Boolean(person.suspended_at)}>
                    {person.is_owner ? "Remove admin rights" : "Make admin"}
                  </SubmitButton>
                </form>
              </li>
            )}
            {self && (
              <li className="prs-row"><span className="prs-text"><b>This is you</b><small>You cannot suspend, demote or delete your own login here.</small></span></li>
            )}
          </ul>
        </section>

        {!self && !person.is_owner && (
          <section className="prs-group">
            <h2 className="prs-title">Danger zone</h2>
            <form action={deletePerson} className="prs-box prs-danger">
              <input type="hidden" name="user_id" value={person.id} />
              <div className="prs-row">
                <span className="prs-text"><b>Delete login</b><small>Removes the login and all their board access for good. Cards they made stay. This cannot be undone; suspending is usually enough.</small></span>
              </div>
              <label className="prs-row">
                <span className="prs-text"><b>Confirm</b><small>Type <strong>{person.email}</strong> to confirm.</small></span>
                <span className="prs-ctl">
                  <input className="prs-input" name="confirm" autoComplete="off" required aria-label="Type the email to confirm" />
                  <SubmitButton className="btn btn-danger" data-magnetic="">Delete login</SubmitButton>
                </span>
              </label>
            </form>
          </section>
        )}
      </div>
    </>
  );
}
