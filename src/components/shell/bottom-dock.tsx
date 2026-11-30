"use client";

// Bottom dock on board pages (phase 4.5A): Inbox, Planner, Board, Switch
// boards, in the same place as Trello's. Inbox and Planner open in phase
// 4.5D; until then they are shown but marked "Soon".
import { IconBoards, IconCalendar, IconInbox, IconSwitch } from "@/components/icons";
import { openSwitcher } from "./events";

export function BottomDock() {
  return (
    <nav className="dock" aria-label="Board navigation">
      <button type="button" className="dock-btn" disabled title="Your personal inbox arrives in the next step (4.5D)">
        <IconInbox size={18} /> Inbox <em>Soon</em>
      </button>
      <button type="button" className="dock-btn" disabled title="The planner arrives in the next step (4.5D)">
        <IconCalendar size={18} /> Planner <em>Soon</em>
      </button>
      <button type="button" className="dock-btn is-on" aria-current="page">
        <IconBoards size={18} /> Board
      </button>
      <span className="dock-sep" aria-hidden="true" />
      <button type="button" className="dock-btn" onClick={openSwitcher} title="Switch boards (b)">
        <IconSwitch size={18} /> Switch boards
      </button>
    </nav>
  );
}
