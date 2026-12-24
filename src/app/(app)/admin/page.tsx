import { requireAdmin } from "@/lib/auth";
import Link from "next/link";
import { CountUp } from "@/components/ui/count-up";
import { Flash, tint } from "@/components/brand";
import { IconArrowRight, IconBoards, IconInbox, IconLock, IconPeople, IconShield } from "@/components/icons";
import { authInfo } from "@/lib/admin-tools";
import { fmtAgo } from "@/lib/format";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { AuditList } from "./audit/audit-list";

export const metadata = { title: "Admin" };
type Search = Promise<Record<string, string | string[] | undefined>>;

// Overview: the numbers that matter, what needs attention, and recent changes.
export default async function AdminOverview({ searchParams }: { searchParams: Search }) {
  await requireAdmin(); // pages render alongside the layout, so each checks too
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const admin = supabaseAdmin();

  const [{ data: people }, { data: boards }, { data: members }, { data: invites }, { data: log }, auth] = await Promise.all([
    supabase.from("profiles").select("id, name, email, is_owner, suspended_at"),
    supabase.from("boards").select("id, name, code, archived_at").order("name"),
    supabase.from("board_members").select("board_id, user_id"),
    admin.from("login_allowlist").select("email, invite_expires_at").is("claimed_at", null).not("invite_code_hash", "is", null),
    supabase.from("admin_audit").select("id, at, actor_id, actor_label, action, target_label, details").order("at", { ascending: false }).limit(8),
    authInfo(),
  ]);

  const all = people ?? [];
  const active = all.filter((p) => !p.suspended_at);
  const suspended = all.filter((p) => p.suspended_at);
  const admins = active.filter((p) => p.is_owner);
  const liveBoards = (boards ?? []).filter((b) => !b.archived_at);
  const now = Date.now();
  const pending = (invites ?? []).filter((i) => i.invite_expires_at && new Date(i.invite_expires_at).getTime() > now);
  const expired = (invites ?? []).length - pending.length;
  const memberOf = new Set((members ?? []).map((m) => m.user_id));
  const noBoards = active.filter((p) => !p.is_owner && !memberOf.has(p.id));
  const neverSignedIn = active.filter((p) => !auth.get(p.id)?.lastSignIn);
  const peopleOn = (boardId: string) => (members ?? []).filter((m) => m.board_id === boardId).length;
  const names = new Map(all.map((p) => [p.id, p.name || p.email || ""] as [string, string]));
  const emptyBoards = liveBoards.filter((b) => !(members ?? []).some((m) => m.board_id === b.id));

  const stats = [
    { label: "Active people", value: active.length, href: "/admin/users", icon: <IconPeople size={18} />, tone: "ink" },
    { label: "Admins", value: admins.length, href: "/admin/users?filter=admins", icon: <IconShield size={18} />, tone: "brand" },
    { label: "Suspended", value: suspended.length, href: "/admin/users?filter=suspended", icon: <IconLock size={18} />, tone: suspended.length ? "bad" : "mute" },
    { label: "Pending invites", value: pending.length, href: "/admin/invites", icon: <IconInbox size={18} />, tone: pending.length ? "tape" : "mute" },
    { label: "Active boards", value: liveBoards.length, href: "/admin/boards", icon: <IconBoards size={18} />, tone: "blue" },
  ];

  const todo: { text: string; href: string }[] = [];
  if (noBoards.length) todo.push({ text: `${noBoards.length} ${noBoards.length === 1 ? "person is" : "people are"} on no board yet`, href: "/admin/users?filter=noboards" });
  if (emptyBoards.length) todo.push({ text: `${emptyBoards.length} board${emptyBoards.length === 1 ? " has" : "s have"} nobody on ${emptyBoards.length === 1 ? "it" : "them"}`, href: "/admin/boards" });
  if (expired) todo.push({ text: `${expired} invite${expired === 1 ? " has" : "s have"} expired`, href: "/admin/invites" });
  if (neverSignedIn.length) todo.push({ text: `${neverSignedIn.length} ${neverSignedIn.length === 1 ? "person has" : "people have"} never signed in`, href: "/admin/users" });

  return (
    <>
      <Flash ok={typeof sp.ok === "string" ? sp.ok : ""} error={typeof sp.error === "string" ? sp.error : ""} />
      <div className="stat-row">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className={`stat stat-${s.tone}`}>
            <span className="stat-icon" aria-hidden="true">{s.icon}</span>
            <span className="stat-value"><CountUp value={s.value} /></span>
            <span className="stat-label">{s.label}</span>
          </Link>
        ))}
      </div>

      <div className="two-col two-col-even">
        <section className="panel">
          <header className="panel-head">
            <h2>Needs attention</h2>
            <p>Things an admin usually wants to fix.</p>
          </header>
          {todo.length === 0 ? (
            <p className="muted-sm">All clear. Nothing waiting for you.</p>
          ) : (
            <ul className="todo">
              {todo.map((t) => (
                <li key={t.text}><Link href={t.href}>{t.text} <IconArrowRight size={14} /></Link></li>
              ))}
            </ul>
          )}
          <div className="quick">
            <Link href="/admin/invites" className="btn btn-dark btn-sm">Invite a person</Link>
            <Link href="/admin/boards#new-board" className="btn btn-light btn-sm">Create a board</Link>
          </div>
        </section>

        <section className="panel">
          <header className="panel-head">
            <h2>Boards</h2>
            <p>Active boards and how many people work on each.</p>
          </header>
          {liveBoards.length === 0 ? (
            <p className="muted-sm">No boards yet.</p>
          ) : (
            <ul className="mini-list">
              {liveBoards.map((b) => (
                <li key={b.id}>
                  <Link href={`/admin/boards/${b.id}`}>
                    <span className="board-chip" style={{ background: tint(b.code) }}>{b.code.slice(0, 2)}</span>
                    <span className="mini-name">{b.name}<em>{b.code}</em></span>
                    <span className="mini-count">{peopleOn(b.id)} {peopleOn(b.id) === 1 ? "person" : "people"}</span>
                    <IconArrowRight size={14} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="panel">
        <header className="panel-head panel-head-row">
          <div>
            <h2>Recent admin activity</h2>
            <p>The last changes made in this panel.</p>
          </div>
          <Link href="/admin/audit" className="btn btn-light btn-sm">Full audit log</Link>
        </header>
        <AuditList rows={log ?? []} names={names} />
        {active.length > 0 && (
          <p className="muted-sm foot-note">
            Last sign-in across the team: {fmtAgo([...auth.values()].map((a) => a.lastSignIn).filter(Boolean).sort().at(-1) ?? null)}
          </p>
        )}
      </section>
    </>
  );
}
