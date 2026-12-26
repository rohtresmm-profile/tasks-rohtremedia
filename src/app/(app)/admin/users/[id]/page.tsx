import { Crumbs } from "@/components/ui/crumbs";
import { Select } from "@/components/ui/core/select";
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
import { Group, RoleTag, Setting } from "@/components/ui/core/setting";
import { Submit } from "@/components/ui/core/submit";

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

      <SecretBox />

      {/* One column of grouped boxes, a row per setting: text left, control
          right (OpenRouter-style settings, owner 2026-12-25). */}
      <div className="ad-stack">
        <section className="ad-box ad-pad ad-who">
          <Avatar name={person.name || person.email} size={56} />
          <div className="ad-who-text">
            <h2>{person.name || "No name yet"}{self && " (you)"}</h2>
            <p>{person.email}</p>
            <p>
              <RoleTag role={person.is_owner ? "admin" : "member"} />
              <span className="ui-tag" data-tone={person.suspended_at ? "bad" : "ok"}>{person.suspended_at ? `Suspended ${fmtAgo(person.suspended_at)}` : "Active"}</span>
            </p>
          </div>
          <dl className="ad-facts">
            <div><dt>Last sign-in</dt><dd>{fmtAgo(info?.lastSignIn)}</dd></div>
            <div><dt>Joined</dt><dd>{fmtDateTime(person.created_at)}</dd></div>
            <div><dt>Boards</dt><dd>{person.is_owner ? "All (admin)" : onBoards.length}</dd></div>
          </dl>
        </section>

        <Group title="Details">
          <form action={updatePerson} className="ad-box">
            <input type="hidden" name="user_id" value={person.id} />
            <Setting as="label" title="Name" text="Shown on boards, cards and comments.">
              <input className="ui-input ad-input" name="name" defaultValue={person.name} maxLength={80} required />
            </Setting>
            <Setting as="label" title="Email" text="The address they sign in with.">
              <input className="ui-input ad-input" name="email" type="email" defaultValue={person.email} required />
            </Setting>
            <div className="ad-set" data-end=""><Submit size="md">Save details</Submit></div>
          </form>
        </Group>

        <Group title="Feature access" text="AI features cost money per use, so they stay off until you switch them on for a person.">
          <ul className="ad-box">
            {person.is_owner ? <Setting as="li" title="Every feature" text="Admins always have every feature." /> : ([
              ["ai", "AI writing", "Generate titles and descriptions from the thumbnails and the script.", person.ai_access],
              ["dub", "AI dubbing", "Dub published videos into other languages on each board's Dubbing page.", person.dub_access],
            ] as const).map(([key, name, note, on]) => (
              <Setting key={key} as="li" title={name} text={note}>
                <FeatureSwitch userId={person.id} feature={key} name={name} on={on} disabled={Boolean(person.suspended_at)} />
              </Setting>
            ))}
          </ul>
        </Group>

        <Group title="Board access" text={person.is_owner
          ? "Admins can open every board. Add them to a board to show them as a member."
          : "They only see the boards listed here. Manager runs the board, Editor works on cards, Client views and approves."}>
          <ul className="ad-box">
            {onBoards.length === 0 && <Setting as="li" title="No boards yet" text="Add them to a board below." />}
            {onBoards.map((m) => {
              const b = boardById.get(m.board_id)!;
              return (
                <Setting key={m.board_id} as="li" title={`${b.name}${b.archived_at ? " (archived)" : ""}`} text={b.code}
                  media={<span className="ad-board" style={{ background: tint(b.code) }} aria-hidden="true">{b.code.slice(0, 2)}</span>}>
                  <div className="ad-ctl">
                    <form action={addMember}>
                      <input type="hidden" name="board_id" value={b.id} />
                      <input type="hidden" name="user_id" value={person.id} />
                      <input type="hidden" name="back" value={back} />
                      <Select name="role" defaultValue={m.role} ariaLabel={`Role on ${b.name}`} options={ROLE_OPTIONS} size="sm" />
                      <Submit kind="secondary" size="sm">Save</Submit>
                    </form>
                    <form action={removeMember}>
                      <input type="hidden" name="board_id" value={b.id} />
                      <input type="hidden" name="user_id" value={person.id} />
                      <input type="hidden" name="back" value={back} />
                      <Submit kind="secondary" size="sm" risky>Remove</Submit>
                    </form>
                  </div>
                </Setting>
              );
            })}
            {freeBoards.length > 0 && (
              <li className="ad-set">
                <form action={addMember} className="ad-ctl" data-grow="">
                  <input type="hidden" name="user_id" value={person.id} />
                  <input type="hidden" name="back" value={back} />
                  <Select name="board_id" placeholder="Add to a board…" ariaLabel="Board" className="ad-grow" size="sm"
                    options={freeBoards.map((b) => ({ value: b.id, label: b.name, hint: b.code }))} />
                  <Select name="role" defaultValue="editor" ariaLabel="Role" options={ROLE_OPTIONS} size="sm" />
                  <Submit size="sm">Add</Submit>
                </form>
              </li>
            )}
          </ul>
        </Group>

        <Group title="Account">
          <ul className="ad-box">
            <Setting as="li" title="Password" text="Forgot their password? Make a temporary one, send it privately, and they change it after signing in.">
              <form action={setTempPassword}>
                <input type="hidden" name="user_id" value={person.id} />
                <Submit kind="secondary" size="md">Make temporary password</Submit>
              </form>
            </Setting>
            {!self && (
              <Setting as="li" title={person.suspended_at ? "Suspended" : "Suspend"} text={person.suspended_at
                ? "They cannot sign in or see any board. Their boards, cards and history are kept."
                : "Blocks sign-in and all board access at once, without deleting anything. You can undo it."}>
                {person.suspended_at ? (
                  <form action={reactivatePerson}>
                    <input type="hidden" name="user_id" value={person.id} />
                    <Submit kind="secondary" size="md">Reactivate</Submit>
                  </form>
                ) : person.is_owner ? (
                  <span className="ad-value" data-note="">Remove admin rights first to suspend an admin.</span>
                ) : (
                  <form action={suspendPerson}>
                    <input type="hidden" name="user_id" value={person.id} />
                    <Submit kind="secondary" size="md">Suspend</Submit>
                  </form>
                )}
              </Setting>
            )}
            {!self && (
              <Setting as="li" title="Admin rights" text="Admins see every board and can use this panel. Keep this to very few people.">
                <form action={setAdmin}>
                  <input type="hidden" name="user_id" value={person.id} />
                  <input type="hidden" name="admin" value={person.is_owner ? "0" : "1"} />
                  <Submit kind="secondary" size="md" disabled={Boolean(person.suspended_at)}>{person.is_owner ? "Remove admin rights" : "Make admin"}</Submit>
                </form>
              </Setting>
            )}
            {self && <Setting as="li" title="This is you" text="You cannot suspend, demote or delete your own login here." />}
          </ul>
        </Group>

        {!self && !person.is_owner && (
          <Group title="Danger zone">
            <form action={deletePerson} className="ad-box" data-danger="">
              <input type="hidden" name="user_id" value={person.id} />
              <Setting title="Delete login" text="Removes the login and all their board access for good. Cards they made stay. This cannot be undone; suspending is usually enough." />
              <Setting as="label" title="Confirm" text={<>Type <strong>{person.email}</strong> to confirm.</>}>
                <span className="ad-ctl">
                  <input className="ui-input ad-input" name="confirm" autoComplete="off" required aria-label="Type the email to confirm" />
                  <Submit kind="danger" size="md">Delete login</Submit>
                </span>
              </Setting>
            </form>
          </Group>
        )}
      </div>
    </>
  );
}
