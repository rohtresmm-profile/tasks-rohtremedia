"use client";

// The ☰ button in the top bar. On wide screens it hides or shows the left
// sidebar and remembers the choice (cookie "rt-sidebar"; the root layout
// reads it on the server, so there is no flicker). On
// phones it slides the sidebar in over the page and closes it after you
// pick a page.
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
