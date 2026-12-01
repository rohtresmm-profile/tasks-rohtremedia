import { requireAdmin } from "@/lib/auth";
import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { AuditList } from "./audit-list";

export const metadata = { title: "Audit log · Admin" };
type Search = Promise<Record<string, string | string[] | undefined>>;
const PER_PAGE = 50;

// Every admin action, newest first. Read-only: the database lets admins read
// this log and nobody change it.
export default async function AuditPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin(); // pages render alongside the layout, so each checks too
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(typeof sp.page === "string" ? sp.page : "1", 10) || 1);
  const supabase = await supabaseServer();
  const from = (page - 1) * PER_PAGE;
  const { data, count } = await supabase
    .from("admin_audit")
    .select("id, at, actor_id, actor_label, action, target_label, details", { count: "exact" })
    .order("at", { ascending: false })
    .range(from, from + PER_PAGE - 1);
  const { data: people } = await supabase.from("profiles").select("id, name, email");
  const names = new Map((people ?? []).map((p) => [p.id, p.name || p.email || ""] as [string, string]));
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));

  return (
    <section className="panel">
      <header className="panel-head">
        <h2>Audit log <span className="count">{total}</span></h2>
        <p>Who changed what in the admin panel. Passwords and invite codes are never written here.</p>
      </header>
      <AuditList rows={data ?? []} names={names} />
      {pages > 1 && (
        <nav className="pager" aria-label="Pages">
          {page > 1 ? <Link href={`/admin/audit?page=${page - 1}`} className="btn btn-light btn-sm">Newer</Link> : <span />}
          <span className="muted-sm">Page {page} of {pages}</span>
          {page < pages ? <Link href={`/admin/audit?page=${page + 1}`} className="btn btn-light btn-sm">Older</Link> : <span />}
        </nav>
      )}
    </section>
  );
}
