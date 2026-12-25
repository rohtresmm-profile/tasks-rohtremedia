"use client";

// The Filter button in the board bar and its panel (shortcut: F).
// Filters the cards on the board as you choose; nothing is saved. While a
// filter is on, cards cannot be dragged (their order would be unclear).
import { OVERLAY_OPEN } from "@/components/ui/core/overlay-open";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Avatar } from "@/components/brand";
import { IconCalendar, IconClock, IconClose, IconFilter, IconSearch, IconTag, IconUser } from "@/components/icons";
import { Select } from "@/components/ui/select";
import { activeCount, EMPTY_FILTER, setFilter, setFilterOpen, useBoardFilter, type ActivityFilter, type BoardFilter, type DueFilter } from "@/lib/board-filter";
import { hueOf, type BoardLabel } from "@/lib/labels";

const typing = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return Boolean(el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)));
};

export function BoardFilterButton({ boardId, labels, people, meId }: {
  boardId: string; labels: BoardLabel[]; people: { id: string; name: string }[]; meId: string;
}) {
  const { filter, open } = useBoardFilter(boardId);
  const n = activeCount(filter);
  const panel = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const [top, setTop] = useState<number | null>(null);
  // the panel sits just under the Filter button, against the right edge of the window
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => { const r = btn.current?.getBoundingClientRect(); if (r) setTop(Math.round(r.bottom + 10)); };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);

  // F toggles the panel (not while typing or with another window open); Esc closes it
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.key === "f" || e.key === "F") && !typing(e.target)
          && !document.querySelector(`.modal-wrap, .qe-wrap, .share-wrap, .drawer, .la, .au-scrim, .pop, ${OVERLAY_OPEN}`)) {
        e.preventDefault();
        setFilterOpen(boardId, !open);
      } else if (e.key === "Escape" && open && !document.querySelector(".rt-options")) {
        setFilterOpen(boardId, false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [boardId, open]);

  useEffect(() => {
    if (open) requestAnimationFrame(() => panel.current?.querySelector<HTMLInputElement>(".bf-search input")?.focus());
  }, [open]);

  const set = (fn: (f: BoardFilter) => BoardFilter) => setFilter(boardId, fn);
  const flip = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const others = people.filter((p) => p.id !== meId);

  return (
    <>
      <span className={`bf-btn-wrap${n ? " is-on" : ""}`}>
        <button ref={btn} type="button" className={`bar-btn bar-btn-x bf-btn${open ? " is-open" : ""}`} aria-label={n ? `Filter, ${n} on` : "Filter cards (F)"} title="Filter cards (F)"
          aria-expanded={open} onClick={() => setFilterOpen(boardId, !open)}>
          <IconFilter size={16} />
          <span className="xb" aria-hidden="true">Filter</span>
          {n > 0 && <span className="bf-count">{n}</span>}
        </button>
        {n > 0 && (
          <button type="button" className="bar-btn bf-clear" aria-label="Clear filter" title="Clear filter" onClick={() => setFilter(boardId, EMPTY_FILTER)}>
            <IconClose size={13} />
          </button>
        )}
      </span>

      {open && createPortal(
        <div className="bf" ref={panel} role="dialog" aria-label="Filter cards"
          style={top !== null ? { top, maxHeight: `calc(100vh - ${top + 16}px)` } : undefined}>
          <header className="bf-head">
            <span className="bf-head-icon" aria-hidden="true"><IconFilter size={15} /></span>
            <b>Filter</b>
            <kbd title="Press F to open or close">F</kbd>
            <button type="button" className="icon-btn" aria-label="Close filter" onClick={() => setFilterOpen(boardId, false)}><IconClose size={15} /></button>
          </header>

          <div className="bf-body">
            <section className="bf-sec">
              <p className="bf-label">Keyword</p>
              <label className="bf-search"><IconSearch size={15} />
                <input value={filter.keyword} placeholder="Enter a keyword…" aria-label="Keyword"
                  onChange={(e) => { const v = e.target.value; set((f) => ({ ...f, keyword: v })); }} />
                {filter.keyword && <button type="button" className="icon-btn" aria-label="Clear keyword" onClick={() => set((f) => ({ ...f, keyword: "" }))}><IconClose size={13} /></button>}
              </label>
              <p className="bf-hint">Searches titles, card codes, members, labels and custom fields.</p>
            </section>

            <section className="bf-sec">
              <p className="bf-label">Members</p>
              <Check on={filter.noMembers} onClick={() => set((f) => ({ ...f, noMembers: !f.noMembers }))}
                icon={<span className="bf-ico"><IconUser size={14} /></span>}>No members</Check>
              <Check on={filter.members.includes(meId)} onClick={() => set((f) => ({ ...f, members: flip(f.members, meId) }))}
                icon={<Avatar name={people.find((p) => p.id === meId)?.name ?? "Me"} size={24} />}>Cards assigned to me</Check>
              {others.map((p) => (
                <Check key={p.id} on={filter.members.includes(p.id)} onClick={() => set((f) => ({ ...f, members: flip(f.members, p.id) }))}
                  icon={<Avatar name={p.name} size={24} />}>{p.name}</Check>
              ))}
            </section>

            <section className="bf-sec">
              <p className="bf-label">Card status</p>
              <Check on={filter.complete} onClick={() => set((f) => ({ ...f, complete: !f.complete }))}>Marked as complete</Check>
              <Check on={filter.notComplete} onClick={() => set((f) => ({ ...f, notComplete: !f.notComplete }))}>Not marked as complete</Check>
            </section>

            <section className="bf-sec">
              <p className="bf-label">Due date</p>
              {([
                ["none", "No dates", "bf-ico", <IconCalendar key="i" size={14} />],
                ["overdue", "Overdue", "bf-ico bf-ico-bad", <IconClock key="i" size={14} />],
                ["day", "Due in the next day", "bf-ico bf-ico-soon", <IconClock key="i" size={14} />],
                ["week", "Due in the next week", "bf-ico", <IconClock key="i" size={14} />],
                ["month", "Due in the next month", "bf-ico", <IconClock key="i" size={14} />],
              ] as [DueFilter, string, string, React.ReactNode][]).map(([v, text, cls, icon]) => (
                <Check key={v} on={filter.due.includes(v)} onClick={() => set((f) => ({ ...f, due: flip(f.due, v) }))} icon={<span className={cls}>{icon}</span>}>{text}</Check>
              ))}
            </section>

            <section className="bf-sec">
              <p className="bf-label">Labels</p>
              <Check on={filter.noLabels} onClick={() => set((f) => ({ ...f, noLabels: !f.noLabels }))} icon={<span className="bf-ico"><IconTag size={14} /></span>}>No labels</Check>
              {labels.map((l) => (
                <Check key={l.id} on={filter.labels.includes(l.id)} onClick={() => set((f) => ({ ...f, labels: flip(f.labels, l.id) }))} wide>
                  <span className={`bf-lbl lbl lc-${l.color} lh-${hueOf(l.color)}`}>{l.name || " "}</span>
                </Check>
              ))}
            </section>

            <section className="bf-sec">
              <p className="bf-label">Activity</p>
              {([
                ["week", "Changed in the last week"],
                ["2weeks", "Changed in the last two weeks"],
                ["4weeks", "Changed in the last four weeks"],
                ["quiet", "Not changed in the last four weeks"],
              ] as [ActivityFilter, string][]).map(([v, text]) => (
                <Check key={v} on={filter.activity.includes(v)} onClick={() => set((f) => ({ ...f, activity: flip(f.activity, v) }))}>{text}</Check>
              ))}
            </section>
          </div>

          <footer className="bf-foot">
            <Select ariaLabel="Match" size="sm" className="rt-block" value={filter.exact ? "exact" : "any"} onChange={(v) => set((f) => ({ ...f, exact: v === "exact" }))}
              options={[
                { value: "any", label: "Any match", hint: "Matches any label and any member" },
                { value: "exact", label: "Exact match", hint: "Matches all labels and all members" },
              ]} />
            <button type="button" className="btn btn-light btn-sm" disabled={!n} onClick={() => setFilter(boardId, EMPTY_FILTER)}>Clear all</button>
          </footer>
        </div>,
        document.body,
      )}
    </>
  );
}

function Check({ on, onClick, icon, wide, children }: { on: boolean; onClick: () => void; icon?: React.ReactNode; wide?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} className={`bf-check${on ? " is-on" : ""}${wide ? " is-wide" : ""}`} onClick={onClick}>
      <span className="bf-box" aria-hidden="true">{on && <svg viewBox="0 0 16 16" width="12" height="12"><path d="m3.5 8.4 2.8 2.8 6-6.4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>}</span>
      {icon}
      <span className="bf-text">{children}</span>
    </button>
  );
}
