"use client";

// Admin panel tab that highlights itself on its own section.
import Link from "next/link";
import { usePathname } from "next/navigation";

export function TabLink({ href, children, exact = false }: { href: string; children: React.ReactNode; exact?: boolean }) {
  const path = usePathname();
  const active = exact ? path === href : path === href || path.startsWith(`${href}/`);
  return (
    <Link href={href} className={`admin-tab${active ? " is-active" : ""}`} aria-current={active ? "page" : undefined}>
      {children}
    </Link>
  );
}
