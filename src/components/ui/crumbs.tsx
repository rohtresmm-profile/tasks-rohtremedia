// Breadcrumb like OpenRouter's: a back arrow, the parent page as a plain grey
// link, a small chevron, then the current page (2026-12-25).
import Link from "next/link";
import { IconChevron } from "@/components/icons";

export function Crumbs({ href, parent, current }: { href: string; parent: string; current: string }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <Link href={href} className="crumbs-back" aria-label={`Back to ${parent}`} transitionTypes={["nav-back"]}>
        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M16 10H4M9 5l-5 5 5 5" />
        </svg>
      </Link>
      <Link href={href} className="crumbs-link" transitionTypes={["nav-back"]}>{parent}</Link>
      <IconChevron size={14} className="crumbs-sep" aria-hidden="true" />
      <span className="crumbs-here" aria-current="page">{current}</span>
    </nav>
  );
}
