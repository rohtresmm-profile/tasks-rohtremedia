import { requireAdmin } from "@/lib/auth";
import Link from "next/link";
import { CountUp } from "@/components/ui/count-up";
import { Flash, tint } from "@/components/brand";
import { IconArrowRight, IconBoards, IconInbox, IconLock, IconPeople, IconShield } from "@/components/icons";
import { authInfo } from "@/lib/admin-tools";
import { fmtAgo } from "@/lib/format";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { Button } from "@/components/ui/core/button";
import { Group } from "@/components/ui/core/setting";
import { AuditList } from "./audit/audit-list";

export const metadata = { title: "Admin" };
type Search = Promise<Record<string, string | string[] | undefined>>;

// Overview: the numbers that matter, what needs attention, and recent changes.
// On a computer it fits the window (.ad-fit): the boxes grow with the data, and
// only a long list scrolls, in its box.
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
    supabase.from("admin_audit").select("id, at, actor_id, actor_label, action, target_label, details").order("at", { ascending: false }).limit(15),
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
    { label: "Active people", value: active.length, href: "/admin/users", icon: <IconPeople size={16} /> },
    { label: "Admins", value: admins.length, href: "/admin/users?filter=admins", icon: <IconShield size={16} /> },
    { label: "Suspended", value: suspended.length, href: "/admin/users?filter=suspended", icon: <IconLock size={16} />, tone: suspended.length ? "bad" : undefined },
    { label: "Pending invites", value: pending.length, href: "/admin/invites", icon: <IconInbox size={16} /> },
    { label: "Active boards", value: liveBoards.length, href: "/admin/boards", icon: <IconBoards size={16} /> },
  ];

  const todo: { text: string; href: string }[] = [];
  if (noBoards.length) todo.push({ text: `${noBoards.length} ${noBoards.length === 1 ? "person is" : "people are"} on no board yet`, href: "/admin/users?filter=noboards" });
  if (emptyBoards.length) todo.push({ text: `${emptyBoards.length} board${emptyBoards.length === 1 ? " has" : "s have"} nobody on ${emptyBoards.length === 1 ? "it" : "them"}`, href: "/admin/boards" });
  if (expired) todo.push({ text: `${expired} invite${expired === 1 ? " has" : "s have"} expired`, href: "/admin/invites" });
  if (neverSignedIn.length) todo.push({ text: `${neverSignedIn.length} ${neverSignedIn.length === 1 ? "person has" : "people have"} never signed in`, href: "/admin/users" });

  return (
    <>
      <Flash ok={typeof sp.ok === "string" ? sp.ok : ""} error={typeof sp.error === "string" ? sp.error : ""} />
      <div className="ad-stack ad-fit">
        <div className="ad-stats">
          {stats.map((s) => (
            <Link key={s.label} href={s.href} className="ad-stat" data-tone={s.tone}>
              <span>{s.icon} {s.label}</span>
              <strong><CountUp value={s.value} /></strong>
            </Link>
          ))}
        </div>

        <div className="ad-three">
          <Group title="Needs attention" text="Things an admin usually wants to fix.">
            <div className="ad-box">
              {todo.length === 0 ? <p className="ad-none">All clear. Nothing waiting for you.</p> : (
                <ul className="ad-links">
                  {todo.map((t) => <li key={t.text}><Link href={t.href}><span>{t.text}</span> <IconArrowRight size={16} /></Link></li>)}
                </ul>
              )}
              <div className="ad-foot">
                <span className="ad-acts">
                  <Button size="sm" href="/admin/invites">Invite a person</Button>
                  <Button size="sm" href="/admin/boards#new-board">Create a board</Button>
                </span>
              </div>
            </div>
          </Group>

          <Group title="Boards" text="Active boards and how many people work on each.">
            <div className="ad-box">
              {liveBoards.length === 0 ? <p className="ad-none">No boards yet.</p> : (
                <ul className="ad-links">
                  {liveBoards.map((b) => (
                    <li key={b.id}>
                      <Link href={`/admin/boards/${b.id}`}>
                        <span className="ad-board" style={{ background: tint(b.code) }} aria-hidden="true">{b.code.slice(0, 2)}</span>
                        <span>{b.name} <span className="ad-mono">{b.code}</span></span>
                        <small>{peopleOn(b.id)} {peopleOn(b.id) === 1 ? "person" : "people"}</small>
                        <IconArrowRight size={16} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Group>

          <Group title="Recent admin activity" text="The last changes made in this panel.">
            <div className="ad-box">
              <AuditList rows={log ?? []} names={names} />
              <div className="ad-foot">
                <span>Last team sign-in: {fmtAgo([...auth.values()].map((a) => a.lastSignIn).filter(Boolean).sort().at(-1) ?? null)}</span>
                <Button size="sm" href="/admin/audit">Full audit log</Button>
              </div>
            </div>
          </Group>
        </div>
      </div>
    </>
  );
}
