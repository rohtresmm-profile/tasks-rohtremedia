"use client";

// Bottom dock (phase 4.5A, completed in 4.5D): Inbox, Planner, Board, Switch
// boards, in the same place as Trello's. Inbox opens your private inbox
// panel on the left; Planner is the month calendar of due dates.
import Link, { useLinkStatus } from "next/link";
import { useEffect, useState } from "react";
import { IconBoards, IconCalendar, IconInbox, IconSwitch } from "@/components/icons";
import { INBOX_STATE, openSwitcher, toggleInbox } from "./events";

// Tabs answer at once: the tapped tab lights up and its underline slides in
// before the next page has loaded, a thin bar runs under it while it loads,
// and every press has a small spring. Reduced motion turns the movement off.
function Pending() {
  const { pending } = useLinkStatus();
  return <span className={`dock-pending${pending ? " is-on" : ""}`} aria-hidden="true" />;
}

export function BottomDock({ active, boardHref }: { active: "board" | "planner"; boardHref: string }) {
  const [inbox, setInbox] = useState(false);
  const [tapped, setTapped] = useState<"board" | "planner" | null>(null);
  useEffect(() => setTapped(null), [active]);
  const current = tapped ?? active;
  useEffect(() => {
    const onState = (e: Event) => setInbox(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener(INBOX_STATE, onState);
    return () => window.removeEventListener(INBOX_STATE, onState);
  }, []);

  return (
    <nav className="dock" aria-label="Board navigation">
      <button type="button" className={`dock-btn${inbox ? " is-on" : ""}`} aria-pressed={inbox} onClick={toggleInbox} title="Your private inbox">
        <IconInbox size={18} /> <span>Inbox</span>
      </button>
      <Link href="/planner" className={`dock-btn${current === "planner" ? " is-on" : ""}`} aria-current={active === "planner" ? "page" : undefined}
        onClick={() => { if (active !== "planner") setTapped("planner"); }}>
        <IconCalendar size={18} /> <span>Planner</span><Pending />
      </Link>
      <Link href={boardHref} className={`dock-btn${current === "board" ? " is-on" : ""}`} aria-current={active === "board" ? "page" : undefined}
        onClick={() => { if (active !== "board") setTapped("board"); }}>
        <IconBoards size={18} /> <span>Board</span><Pending />
      </Link>
      <span className="dock-sep" aria-hidden="true" />
      <button type="button" className="dock-btn" onClick={openSwitcher} title="Switch boards (b)">
        <IconSwitch size={18} /> <span>Switch boards</span>
      </button>
    </nav>
  );
}
