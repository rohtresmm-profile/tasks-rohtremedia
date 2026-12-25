"use client";

// Bottom dock: Inbox, Planner, Board, Switch boards, in Rohtrello's own look.
// A graphite bar with three parts:
//  - Inbox, a toggle: a red dot lights up while your inbox is open.
//  - Planner and Board, the two pages: a red highlight slides to the one you
//    are on (it moves as soon as you tap, before the page has loaded, and a
//    thin bar runs under it while it loads).
//  - Switch boards, with its keyboard key (B).
import Link, { useLinkStatus } from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { IconBoards, IconCalendar, IconInbox, IconSwitch } from "@/components/icons";
import { Tooltip } from "@/components/ui/core/tooltip";
import { INBOX_STATE, openSwitcher, toggleInbox } from "./events";

function Pending() {
  const { pending } = useLinkStatus();
  return <span className={`dock-pending${pending ? " is-on" : ""}`} aria-hidden="true" />;
}

type Page = "board" | "planner";

export function BottomDock({ active, boardHref }: { active: Page; boardHref: string }) {
  const [inbox, setInbox] = useState(false);
  const [tapped, setTapped] = useState<Page | null>(null);
  useEffect(() => setTapped(null), [active]);
  const current = tapped ?? active;
  useEffect(() => {
    const onState = (e: Event) => setInbox(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener(INBOX_STATE, onState);
    return () => window.removeEventListener(INBOX_STATE, onState);
  }, []);

  // The sliding highlight follows the current page's tab.
  const tabs = useRef<Record<Page, HTMLAnchorElement | null>>({ planner: null, board: null });
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);
  const place = useCallback(() => {
    const el = tabs.current[current];
    if (el) setThumb({ left: el.offsetLeft, width: el.offsetWidth });
  }, [current]);
  useLayoutEffect(() => { place(); }, [place]);
  useEffect(() => {
    window.addEventListener("resize", place);
    void document.fonts?.ready.then(place);   // tab widths change once the font has loaded
    return () => window.removeEventListener("resize", place);
  }, [place]);

  const tab = (page: Page, href: string, label: string, icon: React.ReactNode) => (
    <Link ref={(el) => { tabs.current[page] = el; }} href={href} className="sh-dock-btn" data-on={current === page || undefined}
      aria-label={label} aria-current={active === page ? "page" : undefined} onClick={() => { if (active !== page) setTapped(page); }}>
      <span className="sh-dock-icon">{icon}</span><span className="sh-dock-text">{label}</span><Pending />
    </Link>
  );

  return (
    <nav className="dock sh-dock" aria-label="Board navigation">
      <Tooltip label="Your private inbox" side="top">
        <button type="button" className="sh-dock-btn sh-dock-inbox" aria-label="Inbox" data-on={inbox || undefined} aria-pressed={inbox} onClick={toggleInbox}>
          <span className="sh-dock-icon"><IconInbox size={18} /></span>
          <span className="sh-dock-text">Inbox</span>
          <i className="sh-dock-dot" aria-hidden="true" />
        </button>
      </Tooltip>

      <div className="sh-dock-pages">
        {thumb && <span className="sh-dock-thumb" style={{ transform: `translateX(${thumb.left}px)`, width: thumb.width }} aria-hidden="true" />}
        {tab("planner", "/planner", "Planner", <IconCalendar size={18} />)}
        {tab("board", boardHref, "Board", <IconBoards size={18} />)}
      </div>

      <button type="button" className="sh-dock-btn" aria-label="Switch boards" aria-keyshortcuts="b" onClick={openSwitcher}>
        <span className="sh-dock-icon"><IconSwitch size={18} /></span>
        <span className="sh-dock-text">Switch boards</span>
        <kbd className="ui-kbd" aria-hidden="true">B</kbd>
      </button>
    </nav>
  );
}
