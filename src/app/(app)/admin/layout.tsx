import { TabLink } from "@/components/admin/tab-link";
import { requireAdmin } from "@/lib/auth";

// Admin panel frame: title and tabs. Every admin page and action also checks
// requireAdmin() itself; this layout check is only the first gate.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="pg ad-panel">
      <div className="ad-top">
        <div className="admin-head">
          <p className="pg-over">Admin panel</p>
          <h1 className="pg-title">Manage Rohtrello</h1>
        </div>
        <nav className="admin-tabs" aria-label="Admin sections">
          <TabLink href="/admin" exact>Overview</TabLink>
          <TabLink href="/admin/users">People</TabLink>
          <TabLink href="/admin/invites">Invites</TabLink>
          <TabLink href="/admin/boards">Boards</TabLink>
          <TabLink href="/admin/audit">Audit log</TabLink>
          <TabLink href="/admin/developers">Developers</TabLink>
          <TabLink href="/admin/integrations">Integrations</TabLink>
        </nav>
      </div>
      {children}
    </div>
  );
}
