import { requireAdmin } from "@/lib/auth";
import Link from "next/link";
import { Avatar, Flash } from "@/components/brand";
import { IconChevron, IconSearch } from "@/components/icons";
import { authInfo } from "@/lib/admin-tools";
import { fmtAgo, fmtDate } from "@/lib/format";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "People · Admin" };
type Search = Promise<Record<string, string | string[] | undefined>>;

const FILTERS = [
  { key: "all", label: "Everyone" },
  { key: "admins", label: "Admins" },
  { key: "suspended", label: "Suspended" },
  { key: "noboards", label: "On no board" },
] as const;

export default async function UsersPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin(); // pages render alongside the layout, so each checks too
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().toLowerCase();
  const filter = FILTERS.some((f) => f.key === sp.filter) ? (sp.filter as string) : "all";
  const supabase = await supabaseServer();

  const [{ data: people }, { data: members }, auth] = await Promise.all([
    supabase.from("profiles").select("id, name, email, is_owner, suspended_at, created_at").order("name"),
    supabase.from("board_members").select("user_id"),
    authInfo(),
  ]);
  const boardCount = new Map<string, number>();
  for (const m of members ?? []) boardCount.set(m.user_id, (boardCount.get(m.user_id) ?? 0) + 1);

  const rows = (people ?? []).filter((p) => {
    if (q && !`${p.name} ${p.email}`.toLowerCase().includes(q)) return false;
    if (filter === "admins") return p.is_owner && !p.suspended_at;
    if (filter === "suspended") return Boolean(p.suspended_at);
    if (filter === "noboards") return !p.is_owner && !p.suspended_at && !boardCount.get(p.id);
    return true;
  });

  return (
    <>
      <Flash ok={typeof sp.ok === "string" ? sp.ok : ""} error={typeof sp.error === "string" ? sp.error : ""} />
      <div className="toolbar">
        <form className="search-box" action="/admin/users">
          <IconSearch size={16} />
          <input name="q" defaultValue={q} placeholder="Search by name or email" aria-label="Search people" />
          {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
        </form>
        <div className="seg" role="tablist" aria-label="Filter">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={`/admin/users?${new URLSearchParams({ ...(q ? { q } : {}), ...(f.key !== "all" ? { filter: f.key } : {}) })}`}
              className={filter === f.key ? "is-on" : ""}
            >
              {f.label}
            </Link>
          ))}
        </div>
        <Link href="/admin/invites" className="btn btn-dark btn-sm toolbar-end">Invite a person</Link>
      </div>

      <div className="table-wrap panel">
        <table className="table">
          <thead>
            <tr>
              <th>Person</th>
              <th>Role</th>
              <th>Boards</th>
              <th>Last sign-in</th>
              <th>Joined</th>
              <th>Status</th>
              <th aria-label="Open" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={7} className="table-empty">Nobody matches. Try another search or filter.</td></tr>
            )}
            {rows.map((p) => (
              <tr key={p.id} className="row-link">
                <td>
                  <Link href={`/admin/users/${p.id}`} className="person-cell" transitionTypes={["nav-forward"]}>
                    <Avatar name={p.name || p.email} size={32} />
                    <span>
                      <strong>{p.name || "No name yet"}</strong>
                      <em>{p.email}</em>
                    </span>
                  </Link>
                </td>
                <td>{p.is_owner ? <span className="role-pill role-pill-dark">Admin</span> : <span className="role-pill role-pill-soft">Member</span>}</td>
                <td className="cell-text">{p.is_owner ? "All" : boardCount.get(p.id) ?? 0}</td>
                <td className="cell-text">{fmtAgo(auth.get(p.id)?.lastSignIn)}</td>
                <td className="cell-text">{fmtDate(p.created_at)}</td>
                <td>{p.suspended_at ? <span className="status status-bad">Suspended</span> : <span className="status status-ok">Active</span>}</td>
                <td className="cell-go"><IconChevron size={16} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
