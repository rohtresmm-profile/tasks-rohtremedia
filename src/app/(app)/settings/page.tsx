// Settings, laid out like Trello's settings: a left menu with Personal
// settings (Profile and visibility, Activity, Cards, Notifications, Display,
// Applications, AI settings) and the current Workspace (Settings, Boards,
// Members, Automations), and the chosen section in a centred column. Everything shown here is real data from Rohtrello; row-level
// security decides what each person sees.
import { Fragment } from "react";
import Link from "next/link";
import { SlideSwap } from "@/components/page-transition";
import { SideBack } from "@/components/shell/side-back";
import { Avatar, Flash, LogoMark } from "@/components/brand";
import { Sentence } from "@/components/board/comments-panel";
import {
  IconApps, IconBell, IconBoards, IconBolt, IconCheckBox, IconClock, IconExternal, IconEye, IconKey, IconLock, IconPeople, IconSettings,
  IconShield, IconSpark, IconUser,
} from "@/components/icons";
import { currentWorkspace } from "@/lib/workspace";
import { WorkspaceForm } from "./workspace-form";
import { ActivityRange } from "./activity-range";
import { activityParts, type Part } from "@/lib/activity";
import { requireMe } from "@/lib/auth";
import { cardCode } from "@/lib/card-code";
import { dueShort } from "@/lib/due";
import { fmtAgo, fmtDate, fmtDateTime } from "@/lib/format";
import { supabaseServer } from "@/lib/supabase/server";
import { changePassword, clearReadNotices, readAllNotices } from "./actions";
import { PatternsToggle } from "./display-toggle";
import { DigestToggle } from "./digest-toggle";
import { emailReady } from "@/lib/digest";
import { aiReady } from "@/lib/ai-rewrite";
import { Button } from "@/components/ui/core/button";
import { PasswordField } from "@/components/ui/core/password-field";
import { Group, PageHead, RoleTag, Setting } from "@/components/ui/core/setting";
import { Submit } from "@/components/ui/core/submit";
import { ProfileEditor } from "./profile-editor";
import { googleReady } from "@/lib/google-login";
import { passColor } from "@/lib/crew";

export const metadata = { title: "Settings" };
type Search = Promise<Record<string, string | string[] | undefined>>;

type Tab = "profile" | "security" | "activity" | "cards" | "notifications" | "display" | "applications" | "ai"
  | "workspace" | "boards" | "members" | "automations";
const PERSONAL: [Tab, string, React.ReactNode][] = [
  ["profile", "Profile and visibility", <IconUser key="i" size={18} />],
  ["security", "Password and sign-in", <IconLock key="i" size={18} />],
  ["activity", "Activity", <IconClock key="i" size={18} />],
  ["cards", "Cards", <IconCheckBox key="i" size={18} />],
  ["notifications", "Notifications", <IconBell key="i" size={18} />],
  ["display", "Display", <IconEye key="i" size={18} />],
  ["applications", "Applications", <IconApps key="i" size={18} />],
  ["ai", "AI settings", <IconSpark key="i" size={18} />],
];
const WORKSPACE: [Tab, string, React.ReactNode, boolean][] = [
  ["workspace", "Settings", <IconSettings key="i" size={18} />, false],
  ["boards", "Boards", <IconBoards key="i" size={18} />, false],
  ["members", "Members", <IconPeople key="i" size={18} />, false],
  ["automations", "Automations", <IconBolt key="i" size={18} />, false],
];
const WS_KIND: Record<string, string> = { company: "Company workspace", team: "Team workspace", personal: "Personal workspace · only you" };
const RULE_KIND: Record<string, string> = { schedule: "Scheduled", due: "Due date", card_button: "Card button", board_button: "Board button" };
const titleOf = (c: { title_a: string | null; title_b: string | null; title_c: string | null; title_chosen: string | null }) =>
  (c.title_chosen === "b" ? c.title_b : c.title_chosen === "c" ? c.title_c : c.title_a) || c.title_a || "Untitled";

export default async function SettingsPage({ searchParams }: { searchParams: Search }) {
  const me = await requireMe();
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : "";
  const ok = typeof sp.ok === "string" ? sp.ok : "";
  const asked = (typeof sp.tab === "string" ? sp.tab : "profile") as Tab;
  const allowed = [...PERSONAL.map((t) => t[0]), ...WORKSPACE.filter((t) => !t[3] || me.isOwner).map((t) => t[0])];
  const tab: Tab = allowed.includes(asked) ? asked : "profile";
  const supabase = await supabaseServer();
  const { current: ws } = await currentWorkspace(me.id);
  const wsName = ws?.name ?? "RohTre Media";

  let body: React.ReactNode = null;

  if (tab === "profile") {
    // Only things about the person (owner, 2026-12-26); work and numbers have their own tabs.
    const [{ data: d, error: noTables }, { data: c }, { data: row }] = await Promise.all([
      supabase.from("profile_details").select("job, skills, about, hours, color").eq("user_id", me.id).maybeSingle(),
      supabase.from("profile_contacts").select("phone, shared").eq("user_id", me.id).maybeSingle(),
      supabase.from("profiles").select("created_at").eq("id", me.id).maybeSingle(),
    ]);
    body = (
      <>
        <PageHead title="Your profile" text="Who you are in the studio, and how your team can reach you." />
        <ProfileEditor email={me.email} role={me.isOwner ? "admin" : "member"} studio={wsName} since={fmtDate(row?.created_at)} ready={!noTables}
          saved={{
            name: me.name, job: d?.job ?? "", skills: d?.skills ?? [], about: d?.about ?? "", hours: d?.hours ?? "", color: passColor(d?.color),
            phone: c?.phone ?? "", shared: c?.shared ?? false,
          }} />
      </>
    );
  }

  if (tab === "security") {
    const google = await googleReady();
    body = (
      <>
        <PageHead title="Password and sign-in" text="How you get into Rohtrello." />
        <Group title="Password">
          <form action={changePassword} className="ad-box">
            <Setting as="label" title="New password" text="At least 12 characters. You stay signed in on this device.">
              <span className="ad-input"><PasswordField name="password" autoComplete="new-password" minLength={12} required /></span>
            </Setting>
            <Setting as="label" title="Repeat it" text="Type the same password again.">
              <span className="ad-input"><PasswordField name="repeat" autoComplete="new-password" minLength={12} required /></span>
            </Setting>
            <div className="ad-set" data-end=""><Submit size="md">Change password</Submit></div>
          </form>
        </Group>
        <Group title="Ways to sign in">
          <ul className="ad-box">
            <Setting as="li" title="Email and password" text={me.email}><span className="ui-tag" data-tone="ok">On</span></Setting>
            <Setting as="li" title="Google" text={google ? `Use Continue with Google on the sign-in page with ${me.email}.` : "Not switched on for Rohtrello yet."}>
              <span className="ui-tag" data-tone={google ? "ok" : undefined}>{google ? "On" : "Off"}</span>
            </Setting>
          </ul>
        </Group>
      </>
    );
  }

  if (tab === "activity") {
    // Time frame: ?range=7|30|90|all (default 30) or ?from=YYYY-MM-DD&to=YYYY-MM-DD
    const day = /^\d{4}-\d{2}-\d{2}$/;
    const from = typeof sp.from === "string" && day.test(sp.from) ? sp.from : "";
    const to = typeof sp.to === "string" && day.test(sp.to) ? sp.to : "";
    const custom = Boolean(from && to && from <= to);
    const range = typeof sp.range === "string" && ["7", "30", "90", "all"].includes(sp.range) ? sp.range : "30";
    const fmtDay = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    const label = custom ? `${fmtDay(from)} – ${fmtDay(to)}` : range === "all" ? "All time" : `Last ${range} days`;
    // 20 rows at a time; "Load more" adds the next 20 (?show=40, 60…)
    const PAGE = 20;
    const show = Math.min(Math.max(Number.parseInt(typeof sp.show === "string" ? sp.show : "", 10) || PAGE, PAGE), 1000);
    let q = supabase.from("activity").select("id, action, data, at, card_id, boards(code, name), cards(number)", { count: "exact" }).eq("actor_id", me.id);
    if (custom) {
      const end = new Date(`${to}T00:00:00`); end.setDate(end.getDate() + 1);
      q = q.gte("at", new Date(`${from}T00:00:00`).toISOString()).lt("at", end.toISOString());
    } else if (range !== "all") {
      q = q.gte("at", new Date(Date.now() - Number(range) * 86_400_000).toISOString());
    }
    const { data, count } = await q.order("at", { ascending: false }).range(0, show - 1);
    const total = count ?? data?.length ?? 0;
    const moreHref = `/settings?tab=activity&${custom ? `from=${from}&to=${to}` : `range=${range}`}&show=${show + PAGE}`;
    body = (
      <>
        <PageHead title="Activity" text="What you did, on every board.">
          <ActivityRange range={custom ? "" : range} from={custom ? from : ""} to={custom ? to : ""} label={label} />
        </PageHead>
        <section className="ad-box" aria-label={`${label}: ${total.toLocaleString("en-IN")} ${total === 1 ? "action" : "actions"}`}>
          {!data?.length ? <p className="ad-none">Nothing in this time frame.</p> : (
            <ol className="ad-log">
              {data.map((r) => {
                const b = r.boards as unknown as { code: string; name: string } | null;
                const n = (r.cards as unknown as { number: number } | null)?.number;
                const code = b?.code ?? "";
                const card: Part = n ? { text: cardCode(code, n), href: `/b/${code}?card=${n}` } : "a card";
                return (
                  <li key={r.id}>
                    <i aria-hidden="true" />
                    <div>
                      <p><b>You</b> <Sentence parts={activityParts(r.action, r.data, card, code)} /></p>
                      {b && <small><Link href={`/b/${code}`}>{b.name}</Link></small>}
                    </div>
                    <time dateTime={r.at} title={fmtDateTime(r.at)}>{fmtAgo(r.at)}</time>
                  </li>
                );
              })}
            </ol>
          )}
          {total > 0 && (
            <div className="ad-foot">
              <span>{total > (data?.length ?? 0)
                ? `Showing ${(data?.length ?? 0).toLocaleString("en-IN")} of ${total.toLocaleString("en-IN")} actions`
                : `${total.toLocaleString("en-IN")} ${total === 1 ? "action" : "actions"}`}</span>
              {total > (data?.length ?? 0) && <Button size="sm" href={moreHref} scroll={false} prefetch={false}>Load more</Button>}
            </div>
          )}
        </section>
      </>
    );
  }

  if (tab === "cards") {
    const { data } = await supabase.from("card_members")
      .select("cards(id, number, title_a, title_b, title_c, title_chosen, due_at, completed_at, archived_at, boards(code, name), lists(name))")
      .eq("user_id", me.id);
    type Row = { id: string; number: number; title_a: string | null; title_b: string | null; title_c: string | null; title_chosen: string | null;
      due_at: string | null; completed_at: string | null; archived_at: string | null; boards: { code: string; name: string } | null; lists: { name: string } | null };
    const cards = (data ?? []).map((r) => r.cards as unknown as Row | null).filter((c): c is Row => Boolean(c) && !c!.archived_at)
      .sort((a, b) => (a.due_at ?? "9") < (b.due_at ?? "9") ? -1 : 1);
    body = (
      <>
        <PageHead title="Cards" text="Cards you are a member of, soonest due first." />
        <section className="ad-box ad-scroll">
          {!cards.length ? <p className="ad-none">You are not on any open card.</p> : (
            <table className="ad-table">
              <thead><tr><th>Card</th><th>Board</th><th>List</th><th>Due</th></tr></thead>
              <tbody>
                {cards.map((c) => (
                  <tr key={c.id} data-link="">
                    <td><Link href={`/b/${c.boards?.code}?card=${c.number}`} className="ad-cell">
                      <span><b><span className="ad-mono">{cardCode(c.boards?.code ?? "", c.number)}</span>{titleOf(c)}</b></span>
                    </Link></td>
                    <td>{c.boards?.name}</td>
                    <td>{c.lists?.name}{c.completed_at && <> <span className="ui-tag" data-tone="ok">Complete</span></>}</td>
                    <td>{c.due_at ? dueShort(c.due_at) : "None"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </>
    );
  }

  if (tab === "notifications") {
    const [{ count: unread }, { count: total }, { data: prefs }] = await Promise.all([
      supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", me.id).is("read_at", null),
      supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", me.id),
      supabase.from("profiles").select("digest_email").eq("id", me.id).maybeSingle(),
    ]);
    body = (
      <>
        <PageHead title="Notifications" text="What reaches your bell, and keeping it tidy." />
        <div className="ad-box">
          <Setting title="Your bell" text={`${unread ?? 0} unread · ${total ?? 0} in total`}>
            <div className="ad-ctl">
              <form action={readAllNotices}><Submit kind="secondary" size="sm" disabled={!unread}>Mark all as read</Submit></form>
              <form action={clearReadNotices}><Submit kind="secondary" size="sm" disabled={(total ?? 0) === (unread ?? 0)}>Clear read</Submit></form>
            </div>
          </Setting>
        </div>
        <Group title="Email">
          <div className="ad-box"><DigestToggle on={prefs?.digest_email ?? true} connected={await emailReady()} canTest={me.isOwner} /></div>
        </Group>
        <Group title="You are notified when">
          <div className="ad-box">
            <ul className="ad-bullets">
              <li>someone adds you to a card</li>
              <li>someone comments on a card you are on</li>
              <li>someone assigns you a checklist item</li>
              <li>someone adds you to a board</li>
              <li>a card you are on is due within 24 hours</li>
              <li>one of your automation rules could not run</li>
            </ul>
            <p className="ad-text">Never about your own actions. Read notifications are removed after 60 days. New ones arrive live in the bell on any board.</p>
          </div>
        </Group>
      </>
    );
  }

  if (tab === "display") {
    const { data: prefs } = await supabase.from("profiles").select("label_patterns").eq("id", me.id).maybeSingle();
    body = (
      <>
        <PageHead title="Display" text="How boards look for you. Saved on your profile, on every device." />
        <div className="ad-box"><PatternsToggle on={Boolean(prefs?.label_patterns)} /></div>
        <Group title="Keyboard shortcuts">
          <dl className="ad-box ad-pad ad-keys">
            {[["/", "Search cards"], ["B", "Switch boards"], ["F", "Filter the cards on a board"], ["E", "Quick edit the card under the pointer"],
              ["C", "Archive the card under the pointer"], ["Esc", "Close the open panel"]].map(([k, what]) => (
              <Fragment key={k}><dt><kbd className="ui-kbd">{k}</kbd></dt><dd>{what}</dd></Fragment>
            ))}
          </dl>
        </Group>
      </>
    );
  }

  if (tab === "applications") {
    const services: [string, string, boolean][] = [
      ["Cloudflare R2", "File storage for thumbnails, voice-over, copyright checks and attachments", Boolean(process.env.R2_BUCKET)],
      ["OpenAI", "Writes A/B titles and description drafts", await aiReady()],
      ["Resend", "Sends the daily email digest", await emailReady()],
    ];
    body = (
      <>
        <PageHead title="Applications" text="Tools that work with Rohtrello: the REST API, webhooks, n8n and AI agents." />
        <Group title="API and webhooks">
          <div className="ad-box">
            <p className="ad-text">Bots and tools (n8n, upload-post, Python scripts, AI agents) read and change cards with an API key, and hear about changes through signed webhooks. Every change goes through the same rules as the app.</p>
            <div className="ad-foot">
              {me.isOwner
                ? <Button kind="primary" size="sm" href="/admin/developers" icon={<IconKey size={16} />}>API keys and webhooks</Button>
                : <span>API keys are made by an admin. Ask one if a tool needs access.</span>}
              <Link href="/developers" className="btn-ai btn-ai-sm btn-ai-box" target="_blank">API documentation <IconExternal size={14} /></Link>
            </div>
          </div>
        </Group>
        <Group title="Links Rohtrello understands">
          <ul className="ad-box">
            <Setting as="li" title="Frame.io" text="Final render links on a card, checked when saved" />
            <Setting as="li" title="YouTube" text="Published links and reference videos" />
            <Setting as="li" title="Google Drive, Dropbox and others" text="Any link as a card attachment" />
          </ul>
        </Group>
        {me.isOwner && (
          <Group title="Connected services" text="Set on the server (Vercel environment variables). Only admins see this.">
            <ul className="ad-box">
              {services.map(([n, d, on]) => (
                <Setting key={n} as="li" title={n} text={d}><span className="ui-tag" data-tone={on ? "ok" : "bad"}>{on ? "Connected" : "Not set"}</span></Setting>
              ))}
            </ul>
          </Group>
        )}
      </>
    );
  }

  if (tab === "ai") {
    const rows: [string, string, boolean][] = [
      ["A/B titles and descriptions", "Generate three title ideas and a description draft on a card", me.aiAccess],
      ["AI dubbing", "Dub a finished video into other languages (coming in a later phase)", me.dubAccess],
    ];
    body = (
      <>
        <PageHead title="AI settings" text="Which AI features you can use. Everyone can use Rohtrello for their own tasks; AI features are switched on per person by an admin." />
        <div className="ad-box">
          {rows.map(([n, d, on]) => (
            <Setting key={n} title={n} text={d}><span className="ui-tag" data-tone={on ? "ok" : undefined}>{on ? "On for you" : "Off"}</span></Setting>
          ))}
          <div className="ad-foot">
            <span>{me.isOwner
              ? "Admins always have every AI feature. Switch them on or off for other people in Admin → People."
              : "Need an AI feature? Ask an admin to switch it on for you."}</span>
            {me.isOwner && <Button size="sm" href="/admin/users">Manage access</Button>}
          </div>
        </div>
        <Group title="How your data is used">
          <div className="ad-box"><p className="ad-text">Only the card text needed for a request (titles, description, script) is sent to OpenAI when you press Generate. Nothing is sent in the background.</p></div>
        </Group>
      </>
    );
  }

  if (tab === "workspace") {
    const [{ count: boards }, { count: people }, { count: rules }] = await Promise.all([
      ws ? supabase.from("boards").select("id", { count: "exact", head: true }).is("archived_at", null).eq("workspace_id", ws.id)
        : supabase.from("boards").select("id", { count: "exact", head: true }).is("archived_at", null),
      ws ? supabase.from("workspace_members").select("user_id", { count: "exact", head: true }).eq("workspace_id", ws.id)
        : supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase.from("automation_rules").select("id", { count: "exact", head: true }),
    ]);
    const isCompany = !ws || ws.kind === "company";
    const owns = me.isOwner || ws?.role === "owner";
    body = (
      <>
        <PageHead title="Workspace settings" text={`How ${wsName} works. Switch workspace from the menu at the top of the sidebar.`} />
        <section className="ad-box ad-pad ad-who">
          {isCompany ? <LogoMark size={56} /> : <Avatar name={wsName} size={56} />}
          <div className="ad-who-text"><h2>{wsName}</h2><p>{WS_KIND[ws?.kind ?? "company"]}</p></div>
          <dl className="ad-facts">
            <div><dt>Open boards</dt><dd>{boards ?? 0}</dd></div>
            <div><dt>Members</dt><dd>{people ?? 0}</dd></div>
            <div><dt>Automations you can see</dt><dd>{rules ?? 0}</dd></div>
          </dl>
        </section>
        {ws && ws.kind !== "personal" && owns && (
          <Group title="Name"><WorkspaceForm id={ws.id} name={ws.name} canRename canDelete={ws.kind === "team"} /></Group>
        )}
        {(isCompany || ws?.kind === "personal") && (
          <Group title="Visibility">
            <div className="ad-box">
              {isCompany && (
                <Setting title={<><IconShield size={16} /> Private, invite only</>} text="Only people the admin invites can sign in. Each person sees only the boards they are on; admins see every board.">
                  {me.isOwner && <Button size="sm" href="/admin/invites">Invites</Button>}
                </Setting>
              )}
              {ws?.kind === "personal" && (
                <Setting title={<><IconShield size={16} /> Only you</>} text="Boards here are yours. Share a board from its Share button to work on it with someone." />
              )}
            </div>
          </Group>
        )}
        <Group title="The 15-day rule">
          <div className="ad-box">
            <Setting title="Finished cards are deleted after 15 days" text="The clock starts when a card is marked complete, reaches a Done list or is archived. Managers can keep a card 15 more days, twice. Archived lists follow the same rule." />
          </div>
        </Group>
        {me.isOwner && (
          <Group title="Admin">
            <div className="ad-box ad-pad ad-ctl">
              <Button kind="primary" size="md" href="/admin">Admin panel</Button>
              <Button size="md" href="/admin/users">People</Button>
              <Button size="md" href="/admin/boards">Boards</Button>
              <Button size="md" href="/admin/audit">Audit log</Button>
            </div>
          </Group>
        )}
      </>
    );
  }

  if (tab === "boards") {
    const [{ data: boards }, { data: members }] = await Promise.all([
      ws ? supabase.from("boards").select("id, name, code, client_name").is("archived_at", null).eq("workspace_id", ws.id).order("name")
        : supabase.from("boards").select("id, name, code, client_name").is("archived_at", null).order("name"),
      supabase.from("board_members").select("board_id, user_id, role"),
    ]);
    body = (
      <>
        <PageHead title="Boards" text={`Boards in ${wsName} that you can open, with your role on each.`} />
        <section className="ad-box ad-scroll">
          {!boards?.length ? <p className="ad-none">No boards yet.</p> : (
            <table className="ad-table">
              <thead><tr><th>Board</th><th>Client</th><th>People</th><th>Your role</th><th aria-label="Open" /></tr></thead>
              <tbody>
                {boards.map((b) => {
                  const team = (members ?? []).filter((m) => m.board_id === b.id);
                  const mine = team.find((m) => m.user_id === me.id)?.role ?? (me.isOwner ? "admin" : "");
                  return (
                    <tr key={b.id} data-link="">
                      <td><Link href={`/b/${b.code}`} className="ad-cell"><span><b><span className="ad-mono">{b.code}</span>{b.name}</b></span></Link></td>
                      <td>{b.client_name || "None"}</td>
                      <td>{team.length}</td>
                      <td>{mine && <RoleTag role={mine} />}</td>
                      <td data-end="" data-over="">{me.isOwner && <Button size="sm" href={`/admin/boards/${b.id}`}>Manage</Button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      </>
    );
  }

  if (tab === "members") {
    const [{ data: wsPeople }, { data: allPeople }, { data: members }] = await Promise.all([
      ws ? supabase.from("workspace_members").select("role, profiles(id, name, email, is_owner, suspended_at)").eq("workspace_id", ws.id)
        : Promise.resolve({ data: [] as { role: string; profiles: null }[] }),
      supabase.from("profiles").select("id, name, email, is_owner, suspended_at").order("name"),
      supabase.from("board_members").select("user_id"),
    ]);
    type P = { id: string; name: string; email: string; is_owner: boolean; suspended_at: string | null };
    const inWs = (wsPeople ?? []).flatMap((r) => (r.profiles ? [r.profiles as unknown as P] : []));
    const people = (ws && ws.kind !== "company" ? inWs : (allPeople ?? []) as P[]).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
    body = (
      <>
        <PageHead title="Members" text={me.isOwner ? `Everyone in ${wsName}. Change access in the Admin panel.` : `People in ${wsName}.`} />
        <section className="ad-box ad-scroll">
          <table className="ad-table">
            <thead><tr><th>Person</th><th>Role</th><th>Boards</th><th aria-label="Open" /></tr></thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id}>
                  <td><span className="ad-cell"><Avatar name={p.name || p.email} size={32} /><span><b>{p.name || "No name"}</b><small>{p.email}</small></span></span></td>
                  <td>{p.suspended_at ? <span className="ui-tag" data-tone="bad">Suspended</span> : <RoleTag role={p.is_owner ? "admin" : "member"} />}</td>
                  <td>{(members ?? []).filter((m) => m.user_id === p.id).length}</td>
                  <td data-end="">{me.isOwner && <Button size="sm" href={`/admin/users/${p.id}`}>Manage</Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </>
    );
  }

  if (tab === "automations") {
    const { data } = await supabase.from("automation_rules").select("id, trigger, enabled, run_count, last_run_at, last_error, boards(code, name)").order("created_at");
    type T = { type?: string; name?: string };
    body = (
      <>
        <PageHead title="Automations" text="Rules, schedules and buttons on every board you can open. Open a board's lightning button to change them." />
        <section className="ad-box ad-scroll">
          {!data?.length ? <p className="ad-none">No automations yet. Open a board and press the lightning button to make one.</p> : (
            <table className="ad-table">
              <thead><tr><th>Board</th><th>Kind</th><th>Status</th><th>Runs</th><th>Last run</th></tr></thead>
              <tbody>
                {data.map((r) => {
                  const t = r.trigger as unknown as T;
                  const b = r.boards as unknown as { code: string; name: string } | null;
                  return (
                    <tr key={r.id} data-link="">
                      <td><Link href={`/b/${b?.code}`} className="ad-cell"><span><b>{b?.name}</b></span></Link></td>
                      <td>{RULE_KIND[t?.type ?? ""] ?? "Rule"}{t?.name ? ` · ${t.name}` : null}</td>
                      <td data-over="">{r.last_error ? <span className="ui-tag" data-tone="bad" title={r.last_error}>Problem</span>
                        : r.enabled ? <span className="ui-tag" data-tone="ok">On</span> : <span className="ui-tag">Off</span>}</td>
                      <td>{r.run_count}</td>
                      <td>{r.last_run_at ? <time dateTime={r.last_run_at} title={fmtDateTime(r.last_run_at)}>{fmtAgo(r.last_run_at)}</time> : "Never"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      </>
    );
  }

  // 09 Slide direction: a tab further down slides in from the right, one higher up from the left
  const order = [...PERSONAL.map((t) => t[0]), ...WORKSPACE.filter((t) => !t[3] || me.isOwner).map((t) => t[0])] as string[];
  const dir = (id: string): ("nav-forward" | "nav-back")[] => [order.indexOf(id) >= order.indexOf(tab) ? "nav-forward" : "nav-back"];
  const item = ([id, name, icon]: [Tab, string, React.ReactNode, boolean?]) => (
    <Link key={id} href={`/settings?tab=${id}`} className="pg-nav-item" aria-current={tab === id ? "page" : undefined} transitionTypes={dir(id)}>{icon} {name}</Link>
  );
  return (
    <div className="pg-split">
      <aside className="pg-side" aria-label="Settings">
        <SideBack href="/boards" section="Settings" to="boards" />
        <nav className="pg-nav" aria-label="Settings">
          <p className="pg-nav-label">Personal settings</p>
          {PERSONAL.map((t) => item(t))}
          <p className="pg-nav-label">Workspace</p>
          <p className="pg-nav-ws">{!ws || ws.kind === "company" ? <LogoMark size={20} /> : <Avatar name={wsName} size={20} />} {wsName}</p>
          {WORKSPACE.filter((t) => !t[3] || me.isOwner).map((t) => item(t))}
        </nav>
      </aside>
      <div className="pg-main">
        <div className="pg-col">
          <Flash ok={ok} error={error} />
          <SlideSwap k={tab}><div className="ad-stack">{body}</div></SlideSwap>
        </div>
      </div>
    </div>
  );
}
