"use client";

// Admin panel tab that highlights itself on its own section.
import Link from "next/link";
import { dirTo } from "@/components/page-transition";
import { usePathname } from "next/navigation";

const ADMIN_TABS = ["/admin", "/admin/users", "/admin/invites", "/admin/boards", "/admin/audit", "/admin/developers", "/admin/integrations"];
const tabOf = (path: string) => ADMIN_TABS.reduce((best, t, i) => (path === t || path.startsWith(`${t}/`) ? i : best), 0);

export function TabLink({ href, children, exact = false }: { href: string; children: React.ReactNode; exact?: boolean }) {
  const path = usePathname();
  const active = exact ? path === href : path === href || path.startsWith(`${href}/`);
  // next tab slides in from the right, an earlier one from the left
  return (
    <Link href={href} className={`admin-tab${active ? " is-active" : ""}`} aria-current={active ? "page" : undefined}
      transitionTypes={dirTo(tabOf(path), ADMIN_TABS.indexOf(href))}>
      {children}
    </Link>
  );
}
