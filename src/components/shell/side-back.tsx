// First row of a page's own side menu, like OpenRouter's "← Account": an arrow
// and the name of the section you are in. Takes you out of the section, so
// the page needs no × (owner, 2026-12-26). Popups and panels keep their ×.
import Link from "next/link";
import { IconArrowLeft } from "@/components/icons";

export function SideBack({ href, section, to }: { href: string; section: string; /** Where it goes, for the tooltip: "boards" */ to: string }) {
  return (
    <Link href={href} className="sh-back" title={`Back to ${to}`} aria-label={`${section}: back to ${to}`} transitionTypes={["nav-back"]}>
      <IconArrowLeft size={18} /> {section}
    </Link>
  );
}
