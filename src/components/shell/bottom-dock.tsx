"use client";

// Bottom dock: Inbox, Planner, Board, Switch boards, in Rohtrello's own look.
// An ink pill with three parts:
//  - Inbox, a toggle: a yellow dot lights up while your inbox is open.
//  - Planner and Board, the two pages: a red highlight slides to the one you
//    are on (it moves as soon as you tap, before the page has loaded, and a
//    thin yellow bar runs under it while it loads).
//  - Switch boards, with its keyboard key (B).
// Reduced motion turns the movement off.
import Link, { useLinkStatus } from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { IconBoards, IconCalendar, IconInbox, IconSwitch } from "@/components/icons";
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

  return (
    <nav className="dock dk" aria-label="Board navigation">
      <button type="button" className={`dk-btn dk-inbox${inbox ? " is-on" : ""}`} aria-pressed={inbox} onClick={toggleInbox} title="Your private inbox">
        <span className="dk-ico"><IconInbox size={17} /></span>
        <span>Inbox</span>
        <i className="dk-dot" aria-hidden="true" />
      </button>

      <div className="dk-seg">
        {thumb && <span className="dk-thumb" style={{ transform: `translateX(${thumb.left}px)`, width: thumb.width }} aria-hidden="true" />}
        <Link ref={(el) => { tabs.current.planner = el; }} href="/planner" className={`dk-btn dk-tab${current === "planner" ? " is-on" : ""}`}
          aria-current={active === "planner" ? "page" : undefined} onClick={() => { if (active !== "planner") setTapped("planner"); }}>
          <span className="dk-ico"><IconCalendar size={17} /></span><span>Planner</span><Pending />
        </Link>
        <Link ref={(el) => { tabs.current.board = el; }} href={boardHref} className={`dk-btn dk-tab${current === "board" ? " is-on" : ""}`}
          aria-current={active === "board" ? "page" : undefined} onClick={() => { if (active !== "board") setTapped("board"); }}>
          <span className="dk-ico"><IconBoards size={17} /></span><span>Board</span><Pending />
        </Link>
      </div>

      <button type="button" className="dk-btn dk-switch" onClick={openSwitcher} title="Switch boards (b)">
        <span className="dk-ico"><IconSwitch size={17} /></span>
        <span>Switch boards</span>
        <kbd aria-hidden="true">B</kbd>
      </button>
    </nav>
  );
}
