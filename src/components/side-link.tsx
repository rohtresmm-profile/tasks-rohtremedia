"use client";

// Sidebar link that highlights itself on the current page.
import Link from "next/link";
import { usePathname } from "next/navigation";

export function SideLink({ href, children, exact = false, className = "" }: { href: string; children: React.ReactNode; exact?: boolean; className?: string }) {
  const path = usePathname();
  const active = exact ? path === href : path === href || path.startsWith(`${href}/`);
  return (
    <Link href={href} className={`side-link${active ? " is-active" : ""}${className ? ` ${className}` : ""}`} aria-current={active ? "page" : undefined}>
      {children}
    </Link>
  );
}
