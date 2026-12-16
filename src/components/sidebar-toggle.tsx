"use client";

// The ☰ button in the top bar. On wide screens it hides or shows the left
// sidebar and remembers the choice (cookie "rt-sidebar"; the root layout
// reads it on the server, so there is no flicker). On
// phones it slides the sidebar in over the page and closes it after you
// pick a page. On a board (/b/...) the sidebar is hidden so the board gets
// the full width (owner's request 2026-12-16); there the button glides it in
// as a column that pushes the board aside (data-bside="open"), and glides it
// out again, the same motion as the inbox.
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { IconMenu } from "@/components/icons";

const MOBILE = 760;

export function SidebarToggle() {
  const path = usePathname();

  // Close the phone menu after navigating.
  useEffect(() => {
    delete document.documentElement.dataset.mnav;
  }, [path]);

  function toggle() {
    const d = document.documentElement;
    if (window.innerWidth > MOBILE && path.startsWith("/b/")) {
      if (d.dataset.bside === "open") delete d.dataset.bside;
      else d.dataset.bside = "open";
      return;
    }
    if (window.innerWidth <= MOBILE) {
      if (d.dataset.mnav === "open") delete d.dataset.mnav;
      else d.dataset.mnav = "open";
      return;
    }
    const closed = d.dataset.sidebar === "closed";
    if (closed) delete d.dataset.sidebar;
    else d.dataset.sidebar = "closed";
    // Remembered in a cookie so the server renders the same state next time.
    document.cookie = `rt-sidebar=${closed ? "open" : "closed"}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <>
      <button type="button" className="topbar-menu" onClick={toggle} aria-label="Show or hide the sidebar" title="Show or hide the sidebar">
        <IconMenu size={20} />
      </button>
      {/* phones: tapping outside the open menu closes it */}
      <button type="button" className="mnav-scrim" aria-label="Close menu" tabIndex={-1}
        onClick={() => delete document.documentElement.dataset.mnav} />
    </>
  );
}
