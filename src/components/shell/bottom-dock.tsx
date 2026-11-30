"use client";

// Bottom dock (phase 4.5A, completed in 4.5D): Inbox, Planner, Board, Switch
// boards, in the same place as Trello's. Inbox opens your private inbox
// panel on the left; Planner is the month calendar of due dates.
import Link from "next/link";
import { useEffect, useState } from "react";
import { IconBoards, IconCalendar, IconInbox, IconSwitch } from "@/components/icons";
import { INBOX_STATE, openSwitcher, toggleInbox } from "./events";

export function BottomDock({ active, boardHref }: { active: "board" | "planner"; boardHref: string }) {
  const [inbox, setInbox] = useState(false);
  useEffect(() => {
    const onState = (e: Event) => setInbox(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener(INBOX_STATE, onState);
    return () => window.removeEventListener(INBOX_STATE, onState);
  }, []);

  return (
    <nav className="dock" aria-label="Board navigation">
      <button type="button" className={`dock-btn${inbox ? " is-on" : ""}`} aria-pressed={inbox} onClick={toggleInbox} title="Your private inbox">
        <IconInbox size={18} /> Inbox
      </button>
      <Link href="/planner" className={`dock-btn${active === "planner" ? " is-on" : ""}`} aria-current={active === "planner" ? "page" : undefined}>
        <IconCalendar size={18} /> Planner
      </Link>
      <Link href={boardHref} className={`dock-btn${active === "board" ? " is-on" : ""}`} aria-current={active === "board" ? "page" : undefined}>
        <IconBoards size={18} /> Board
      </Link>
      <span className="dock-sep" aria-hidden="true" />
      <button type="button" className="dock-btn" onClick={openSwitcher} title="Switch boards (b)">
        <IconSwitch size={18} /> Switch boards
      </button>
    </nav>
  );
}
