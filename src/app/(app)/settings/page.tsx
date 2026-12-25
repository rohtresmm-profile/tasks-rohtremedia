// Settings, laid out like Trello's settings: a left menu with Personal
// settings (Profile and visibility, Activity, Cards, Notifications, Display,
// Applications, AI settings) and the current Workspace (Settings, Boards,
// Members, Automations), and the chosen section in a centred column. Everything shown here is real data from Rohtrello; row-level
// security decides what each person sees.
import Link from "next/link";
import { SlideSwap } from "@/components/page-transition";
import { Avatar, Flash, LogoMark } from "@/components/brand";
import { Sentence } from "@/components/board/comments-panel";
import {
  IconApps, IconBell, IconBoards, IconBolt, IconCheckBox, IconClock, IconClose, IconExternal, IconEye, IconKey, IconPeople, IconSettings,
  IconShield, IconSpark, IconUser,
} from "@/components/icons";
import { currentWorkspace } from "@/lib/workspace";
import { WorkspaceForm } from "./workspace-form";
import { ActivityRange } from "./activity-range";
import { PasswordInput } from "@/components/password-input";
import { activityParts, type Part } from "@/lib/activity";
import { requireMe } from "@/lib/auth";
import { cardCode } from "@/lib/card-code";
import { dueShort } from "@/lib/due";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { supabaseServer } from "@/lib/supabase/server";
import { changePassword, clearReadNotices, readAllNotices, updateName } from "./actions";
import { PatternsToggle } from "./display-toggle";
import { DigestToggle } from "./digest-toggle";
import { emailReady } from "@/lib/digest";
import { aiReady } from "@/lib/ai-rewrite";
import { SubmitButton } from "@/components/ui/submit-button";
import { ProfileSummary } from "./profile-summary";

export const metadata = { title: "Settings" };
type Search = Promise<Record<string, string | string[] | undefined>>;

type Tab = "profile" | "activity" | "cards" | "notifications" | "display" | "applications" | "ai"
  | "workspace" | "boards" | "members" | "automations";
const PERSONAL: [Tab, string, React.ReactNode][] = [
  ["profile", "Profile and visibility", <IconUser key="i" size={17} />],
  ["activity", "Activity", <IconClock key="i" size={17} />],
  ["cards", "Cards", <IconCheckBox key="i" size={17} />],
  ["notifications", "Notifications", <IconBell key="i" size={17} />],
  ["display", "Display", <IconEye key="i" size={17} />],
  ["applications", "Applications", <IconApps key="i" size={17} />],
  ["ai", "AI settings", <IconSpark key="i" size={17} />],
];
const WORKSPACE: [Tab, string, React.ReactNode, boolean][] = [
  ["workspace", "Settings", <IconSettings key="i" size={17} />, false],
  ["boards", "Boards", <IconBoards key="i" size={17} />, false],
  ["members", "Members", <IconPeople key="i" size={17} />, false],
  ["automations", "Automations", <IconBolt key="i" size={17} />, false],
];
const WS_KIND: Record<string, string> = { company: "Company workspace", team: "Team workspace", personal: "Personal workspace · only you" };
const RULE_KIND: Record<string, string> = { schedule: "Scheduled", due: "Due date", card_button: "Card button", board_button: "Board button" };
const ROLE_NAME: Record<string, string> = { manager: "Manager", editor: "Editor", client: "Client", admin: "Admin" };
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
  const display = me.name || me.email;
  const { current: ws } = await currentWorkspace(me.id);
  const wsName = ws?.name ?? "RohTre Media";

  let body: React.ReactNode = null;

  if (tab === "profile") {
    // OpenRouter-style profile (2026-12-25): who you are, a year of your
    // activity, then name and password as settings rows.
    const { data: acts } = await supabase.from("activity").select("at").eq("actor_id", me.id)
      .gte("at", new Date(Date.now() - 372 * 86_400_000).toISOString()).order("at", { ascending: false }).limit(10000);
    body = (
      <>
        <header className="ps-who">
          <Avatar name={display} size={56} />
          <div>
            <h2>{me.name || "No name yet"}</h2>
            <p>{me.email} <span className={`role-pill ${me.isOwner ? "role-admin" : "role-client"}`}>{me.isOwner ? "Admin" : "Member"}</span></p>
          </div>
        </header>
        <ProfileSummary times={(acts ?? []).map((r) => r.at)} />
        <section className="prs-group">
          <h3 className="prs-title">About</h3>
          <form action={updateName} className="prs-box">
            <label className="prs-row">
              <span className="prs-text"><b>Name</b><small>Shown on cards, comments and activity to everyone on your boards.</small></span>
              <input className="prs-input" name="name" defaultValue={me.name} maxLength={80} required />
            </label>
            <div className="prs-row">
              <span className="prs-text"><b>Email</b><small>Only shown to people on the same boards and to admins. An admin can change it.</small></span>
              <span className="ps-value">{me.email}</span>
            </div>
            <div className="prs-row prs-foot"><SubmitButton className="btn btn-primary" data-magnetic="">Save name</SubmitButton></div>
          </form>
        </section>
        <section className="prs-group">
          <h3 className="prs-title">Password</h3>
          <form action={changePassword} className="prs-box">
            <label className="prs-row">
              <span className="prs-text"><b>New password</b><small>At least 12 characters. You stay signed in on this device.</small></span>
              <span className="prs-field"><PasswordInput name="password" autoComplete="new-password" minLength={12} required /></span>
            </label>
            <label className="prs-row">
              <span className="prs-text"><b>Repeat it</b><small>Type the same password again.</small></span>
              <span className="prs-field"><PasswordInput name="repeat" autoComplete="new-password" minLength={12} required /></span>
            </label>
            <div className="prs-row prs-foot"><SubmitButton className="btn btn-primary" data-magnetic="">Change password</SubmitButton></div>
          </form>
        </section>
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
        <Head title="Activity" text="What you did, on every board." />
        <div className="st-toolbar">
          <span className="st-muted">{total.toLocaleString("en-IN")} {total === 1 ? "action" : "actions"}</span>
          <ActivityRange range={custom ? "" : range} from={custom ? from : ""} to={custom ? to : ""} label={label} />
        </div>
        <section className="st-card">
          {!data?.length ? <p className="st-empty">Nothing in this time frame.</p> : (
            <ol className="st-feed">
              {data.map((r) => {
                const b = r.boards as unknown as { code: string; name: string } | null;
                const n = (r.cards as unknown as { number: number } | null)?.number;
                const code = b?.code ?? "";
                const card: Part = n ? { text: cardCode(code, n), href: `/b/${code}?card=${n}` } : "a card";
                return (
                  <li key={r.id}>
                    <span className="st-dot" aria-hidden="true" />
                    <div>
                      <p><b>You</b> <Sentence parts={activityParts(r.action, r.data, card, code)} /></p>
                      <span className="st-meta">{b ? <Link href={`/b/${code}`}>{b.name}</Link> : null}{b ? " · " : ""}<time dateTime={r.at} title={fmtDateTime(r.at)}>{fmtAgo(r.at)}</time></span>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {total > (data?.length ?? 0) && (
            <div className="st-more">
              <span className="st-muted">Showing {(data?.length ?? 0).toLocaleString("en-IN")} of {total.toLocaleString("en-IN")}</span>
              <Link href={moreHref} scroll={false} prefetch={false} className="btn btn-light btn-sm">Load more</Link>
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
        <Head title="Cards" text="Cards you are a member of, soonest due first." />
        <section className="st-card st-flush">
          {!cards.length ? <p className="st-empty">You are not on any open card.</p> : (
            <table className="table st-table">
              <thead><tr><th>Card</th><th>Board</th><th>List</th><th>Due</th></tr></thead>
              <tbody>
                {cards.map((c) => (
                  <tr key={c.id}>
                    <td><Link href={`/b/${c.boards?.code}?card=${c.number}`} className="st-card-link">
                      <span className="st-code">{cardCode(c.boards?.code ?? "", c.number)}</span> {titleOf(c)}
                    </Link>{c.completed_at && <span className="st-tag st-tag-ok">Complete</span>}</td>
                    <td>{c.boards?.name}</td>
                    <td>{c.lists?.name}</td>
                    <td>{c.due_at ? dueShort(c.due_at) : <span className="st-muted">None</span>}</td>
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
        <Head title="Notifications" text="What reaches your bell, and keeping it tidy." />
        <section className="st-card">
          <div className="st-stats">
            <div><b>{unread ?? 0}</b><span>Unread</span></div>
            <div><b>{total ?? 0}</b><span>In total</span></div>
          </div>
          <div className="st-actions">
            <form action={readAllNotices}><SubmitButton className="btn btn-light btn-sm" disabled={!unread}>Mark all as read</SubmitButton></form>
            <form action={clearReadNotices}><SubmitButton className="btn btn-light btn-sm" disabled={(total ?? 0) === (unread ?? 0)}>Clear read</SubmitButton></form>
          </div>
        </section>
        <section className="st-card">
          <h3>Email</h3>
          <DigestToggle on={prefs?.digest_email ?? true} connected={await emailReady()} canTest={me.isOwner} />
        </section>
        <section className="st-card">
          <h3>You are notified when</h3>
          <ul className="st-list">
            <li>someone adds you to a card</li>
            <li>someone comments on a card you are on</li>
            <li>someone assigns you a checklist item</li>
            <li>someone adds you to a board</li>
            <li>a card you are on is due within 24 hours</li>
            <li>one of your automation rules could not run</li>
          </ul>
          <p className="st-hint">Never about your own actions. Read notifications are removed after 60 days. New ones arrive live in the bell on any board.</p>
        </section>
      </>
    );
  }

  if (tab === "display") {
    const { data: prefs } = await supabase.from("profiles").select("label_patterns").eq("id", me.id).maybeSingle();
    body = (
      <>
        <Head title="Display" text="How boards look for you. Saved on your profile, on every device." />
        <section className="st-card"><PatternsToggle on={Boolean(prefs?.label_patterns)} /></section>
        <section className="st-card">
          <h3>Keyboard shortcuts</h3>
          <dl className="st-keys">
            <dt><kbd>/</kbd></dt><dd>Search cards</dd>
            <dt><kbd>B</kbd></dt><dd>Switch boards</dd>
            <dt><kbd>F</kbd></dt><dd>Filter the cards on a board</dd>
            <dt><kbd>E</kbd></dt><dd>Quick edit the card under the pointer</dd>
            <dt><kbd>C</kbd></dt><dd>Archive the card under the pointer</dd>
            <dt><kbd>Esc</kbd></dt><dd>Close the open panel</dd>
          </dl>
        </section>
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
        <Head title="Applications" text="Tools that work with Rohtrello: the REST API, webhooks, n8n and AI agents." />
        <section className="st-card">
          <h3>API and webhooks</h3>
          <p className="st-hint">Bots and tools (n8n, upload-post, Python scripts, AI agents) read and change cards with an API key, and hear about changes through signed webhooks. Every change goes through the same rules as the app.</p>
          <div className="st-actions">
            {me.isOwner
              ? <Link href="/admin/developers" className="btn btn-primary btn-sm"><IconKey size={15} /> API keys and webhooks</Link>
              : <span className="st-muted">API keys are made by an admin. Ask one if a tool needs access.</span>}
            <Link href="/developers" className="btn-ai btn-ai-sm btn-ai-box" target="_blank">API documentation <IconExternal size={14} /></Link>
          </div>
        </section>
        <section className="st-card">
          <h3>Links Rohtrello understands</h3>
          <ul className="st-apps">
            <li><b>Frame.io</b><span>Final render links on a card, checked when saved</span></li>
            <li><b>YouTube</b><span>Published links and reference videos</span></li>
            <li><b>Google Drive, Dropbox and others</b><span>Any link as a card attachment</span></li>
          </ul>
        </section>
        {me.isOwner && (
          <section className="st-card">
            <h3>Connected services</h3>
            <p className="st-hint">Set on the server (Vercel environment variables). Only admins see this.</p>
            <ul className="st-apps">
              {services.map(([n, d, on]) => (
                <li key={n}><b>{n}</b><span>{d}</span>
                  {on ? <span className="st-tag st-tag-ok">Connected</span> : <span className="st-tag st-tag-bad">Not set</span>}</li>
              ))}
            </ul>
          </section>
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
        <Head title="AI settings" text="Which AI features you can use. Everyone can use Rohtrello for their own tasks; AI features are switched on per person by an admin." />
        <section className="st-card">
          <ul className="st-apps">
            {rows.map(([n, d, on]) => (
              <li key={n}><b>{n}</b><span>{d}</span>
                {on ? <span className="st-tag st-tag-ok">On for you</span> : <span className="st-tag">Off</span>}</li>
            ))}
          </ul>
          <p className="st-hint">{me.isOwner
            ? "Admins always have every AI feature. Switch them on or off for other people in Admin → People."
            : "Need an AI feature? Ask an admin to switch it on for you."}</p>
          {me.isOwner && <div className="st-actions"><Link href="/admin/users" className="btn btn-light btn-sm">Manage access</Link></div>}
        </section>
        <section className="st-card">
          <h3>How your data is used</h3>
          <p className="st-hint">Only the card text needed for a request (titles, description, script) is sent to OpenAI when you press Generate. Nothing is sent in the background.</p>
        </section>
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
        <Head title="Workspace settings" text={`How ${wsName} works. Switch workspace from the menu at the top of the sidebar.`} />
        <section className="st-card st-profile">
          {isCompany ? <LogoMark size={64} /> : <Avatar name={wsName} size={64} />}
          <div>
            <b>{wsName}</b>
            <span>{WS_KIND[ws?.kind ?? "company"]}</span>
          </div>
        </section>
        <section className="st-card">
          <div className="st-stats">
            <div><b>{boards ?? 0}</b><span>Open boards</span></div>
            <div><b>{people ?? 0}</b><span>Members</span></div>
            <div><b>{rules ?? 0}</b><span>Automations you can see</span></div>
          </div>
        </section>
        {ws && ws.kind !== "personal" && owns && (
          <section className="st-card">
            <h3>Name</h3>
            <WorkspaceForm id={ws.id} name={ws.name} canRename canDelete={ws.kind === "team"} />
          </section>
        )}
        {isCompany && <section className="st-card">
          <h3>Visibility</h3>
          <div className="st-row"><div className="st-row-text"><b><IconShield size={14} /> Private, invite only</b>
            <span>Only people the admin invites can sign in. Each person sees only the boards they are on; admins see every board.</span></div>
            {me.isOwner && <Link href="/admin/invites" className="btn btn-light btn-sm">Invites</Link>}</div>
        </section>}
        {ws?.kind === "personal" && (
          <section className="st-card">
            <h3>Visibility</h3>
            <div className="st-row"><div className="st-row-text"><b><IconShield size={14} /> Only you</b>
              <span>Boards here are yours. Share a board from its Share button to work on it with someone.</span></div></div>
          </section>
        )}
        <section className="st-card">
          <h3>The 15-day rule</h3>
          <div className="st-row"><div className="st-row-text"><b>Finished cards are deleted after 15 days</b>
            <span>The clock starts when a card is marked complete, reaches a Done list or is archived. Managers can keep a card 15 more days, twice. Archived lists follow the same rule.</span></div></div>
        </section>
        {me.isOwner && (
          <section className="st-card">
            <h3>Admin</h3>
            <div className="st-actions">
              <Link href="/admin" className="btn btn-primary btn-sm">Admin panel</Link>
              <Link href="/admin/users" className="btn btn-light btn-sm">People</Link>
              <Link href="/admin/boards" className="btn btn-light btn-sm">Boards</Link>
              <Link href="/admin/audit" className="btn btn-light btn-sm">Audit log</Link>
            </div>
          </section>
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
        <Head title="Boards" text={`Boards in ${wsName} that you can open, with your role on each.`} />
        <section className="st-card st-flush">
          {!boards?.length ? <p className="st-empty">No boards yet.</p> : (
            <table className="table st-table">
              <thead><tr><th>Board</th><th>Client</th><th>People</th><th>Your role</th><th aria-label="Open" /></tr></thead>
              <tbody>
                {boards.map((b) => {
                  const team = (members ?? []).filter((m) => m.board_id === b.id);
                  const mine = team.find((m) => m.user_id === me.id)?.role ?? (me.isOwner ? "admin" : "");
                  return (
                    <tr key={b.id}>
                      <td><Link href={`/b/${b.code}`} className="st-card-link"><span className="st-code">{b.code}</span> {b.name}</Link></td>
                      <td>{b.client_name || <span className="st-muted">None</span>}</td>
                      <td>{team.length}</td>
                      <td>{mine && <span className={`role-pill role-${mine}`}>{ROLE_NAME[mine] ?? mine}</span>}</td>
                      <td className="st-right">{me.isOwner && <Link href={`/admin/boards/${b.id}`} className="btn btn-light btn-sm">Manage</Link>}</td>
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
        <Head title="Members" text={me.isOwner ? `Everyone in ${wsName}. Change access in the Admin panel.` : `People in ${wsName}.`} />
        <section className="st-card st-flush">
          <table className="table st-table">
            <thead><tr><th>Person</th><th>Role</th><th>Boards</th><th aria-label="Open" /></tr></thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id}>
                  <td><span className="st-person"><Avatar name={p.name || p.email} size={28} /><span><b>{p.name || "No name"}</b><small>{p.email}</small></span></span></td>
                  <td>{p.suspended_at ? <span className="st-tag st-tag-bad">Suspended</span> : <span className={`role-pill ${p.is_owner ? "role-admin" : "role-client"}`}>{p.is_owner ? "Admin" : "Member"}</span>}</td>
                  <td>{(members ?? []).filter((m) => m.user_id === p.id).length}</td>
                  <td className="st-right">{me.isOwner && <Link href={`/admin/users/${p.id}`} className="btn btn-light btn-sm">Manage</Link>}</td>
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
        <Head title="Automations" text="Rules, schedules and buttons on every board you can open. Open a board's lightning button to change them." />
        <section className="st-card st-flush">
          {!data?.length ? <p className="st-empty">No automations yet. Open a board and press the lightning button to make one.</p> : (
            <table className="table st-table">
              <thead><tr><th>Board</th><th>Kind</th><th>Status</th><th>Runs</th><th>Last run</th></tr></thead>
              <tbody>
                {data.map((r) => {
                  const t = r.trigger as unknown as T;
                  const b = r.boards as unknown as { code: string; name: string } | null;
                  return (
                    <tr key={r.id}>
                      <td><Link href={`/b/${b?.code}`} className="st-card-link">{b?.name}</Link></td>
                      <td>{RULE_KIND[t?.type ?? ""] ?? "Rule"}{t?.name ? <span className="st-muted"> · {t.name}</span> : null}</td>
                      <td>{r.last_error ? <span className="st-tag st-tag-bad" title={r.last_error}>Problem</span>
                        : r.enabled ? <span className="st-tag st-tag-ok">On</span> : <span className="st-tag">Off</span>}</td>
                      <td>{r.run_count}</td>
                      <td>{r.last_run_at ? <time dateTime={r.last_run_at} title={fmtDateTime(r.last_run_at)}>{fmtAgo(r.last_run_at)}</time> : <span className="st-muted">Never</span>}</td>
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
  return (
    <div className="st">
      <aside className="st-nav" aria-label="Settings">
        <p className="st-nav-label">Personal settings</p>
        {PERSONAL.map(([id, name, icon]) => (
          <Link key={id} href={`/settings?tab=${id}`} className={`st-link${tab === id ? " is-on" : ""}`} aria-current={tab === id ? "page" : undefined} transitionTypes={dir(id)}>{icon} {name}</Link>
        ))}
        <p className="st-nav-label">Workspace</p>
        <p className="st-ws">{!ws || ws.kind === "company" ? <LogoMark size={22} /> : <Avatar name={wsName} size={22} />} {wsName}</p>
        {WORKSPACE.filter((t) => !t[3] || me.isOwner).map(([id, name, icon]) => (
          <Link key={id} href={`/settings?tab=${id}`} className={`st-link${tab === id ? " is-on" : ""}`} aria-current={tab === id ? "page" : undefined} transitionTypes={dir(id)}>{icon} {name}</Link>
        ))}
      </aside>
      <main className="st-main">
        <div className="st-col">
        <Link href="/boards" className="icon-btn st-close" aria-label="Close settings" title="Close"><IconClose size={17} /></Link>
        <Flash ok={ok} error={error} />
        <SlideSwap k={tab}>{body}</SlideSwap>
        </div>
      </main>
    </div>
  );
}

function Head({ title, text }: { title: string; text: string }) {
  return (
    <header className="st-head">
      <h1>{title}</h1>
      <p>{text}</p>
    </header>
  );
}
