"use client";

// The Filter button in the board bar and its panel (shortcut: F).
// Filters the cards on the board as you choose; nothing is saved. While a
// filter is on, cards cannot be dragged (their order would be unclear).
import { useEffect } from "react";
import { Avatar } from "@/components/brand";
import { IconCalendar, IconClock, IconClose, IconFilter, IconTag, IconUser } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { IconButton } from "@/components/ui/core/icon-button";
import { OVERLAY_OPEN } from "@/components/ui/core/overlay-open";
import { Popover } from "@/components/ui/core/popover";
import { Select } from "@/components/ui/core/select";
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

  // F opens and closes the panel (not while typing or with another window open)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key.toLowerCase() !== "f" || typing(e.target)) return;
      if (!open && document.querySelector(OVERLAY_OPEN)) return;
      e.preventDefault();
      setFilterOpen(boardId, !open);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [boardId, open]);

  const set = (fn: (f: BoardFilter) => BoardFilter) => setFilter(boardId, fn);
  const flip = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const others = people.filter((p) => p.id !== meId);

  return (
    <span className="bd-filter" data-on={n > 0 || undefined}>
      <Popover title="Filter" width={340} align="end" open={open} onOpenChange={(next) => setFilterOpen(boardId, next)}
        trigger={
          <IconButton size="md" className="bd-filter-btn" label={n ? `Filter, ${n} on` : "Filter cards"} hint="F"
            icon={<><IconFilter size={18} />{n > 0 && <span className="bd-filter-n">{n}</span>}</>} />
        }
        footer={
          <div className="bd-pick-foot">
            <Select ariaLabel="Match" size="sm" value={filter.exact ? "exact" : "any"} onChange={(v) => set((f) => ({ ...f, exact: v === "exact" }))}
              options={[
                { value: "any", label: "Any match", hint: "Matches any label and any member" },
                { value: "exact", label: "Exact match", hint: "Matches all labels and all members" },
              ]} />
            <Button size="sm" disabled={!n} onClick={() => setFilter(boardId, EMPTY_FILTER)}>Clear all</Button>
          </div>
        }>
        <label className="ui-field">
          <span>Keyword</span>
          <input className="ui-input" type="search" value={filter.keyword} placeholder="Enter a keyword…"
            onChange={(e) => { const v = e.target.value; set((f) => ({ ...f, keyword: v })); }} />
          <small>Searches titles, card codes, members, labels and custom fields.</small>
        </label>

        <Group name="Members">
          <Check on={filter.noMembers} onChange={() => set((f) => ({ ...f, noMembers: !f.noMembers }))} icon={<IconUser size={18} />}>No members</Check>
          <Check on={filter.members.includes(meId)} onChange={() => set((f) => ({ ...f, members: flip(f.members, meId) }))}
            icon={<Avatar name={people.find((p) => p.id === meId)?.name ?? "Me"} size={24} />}>Cards assigned to me</Check>
          {others.map((p) => (
            <Check key={p.id} on={filter.members.includes(p.id)} onChange={() => set((f) => ({ ...f, members: flip(f.members, p.id) }))} icon={<Avatar name={p.name} size={24} />}>{p.name}</Check>
          ))}
        </Group>

        <Group name="Card status">
          <Check on={filter.complete} onChange={() => set((f) => ({ ...f, complete: !f.complete }))}>Marked as complete</Check>
          <Check on={filter.notComplete} onChange={() => set((f) => ({ ...f, notComplete: !f.notComplete }))}>Not marked as complete</Check>
        </Group>

        <Group name="Due date">
          {([
            ["none", "No dates", undefined, <IconCalendar key="i" size={18} />],
            ["overdue", "Overdue", "bad", <IconClock key="i" size={18} />],
            ["day", "Due in the next day", "soon", <IconClock key="i" size={18} />],
            ["week", "Due in the next week", undefined, <IconClock key="i" size={18} />],
            ["month", "Due in the next month", undefined, <IconClock key="i" size={18} />],
          ] as [DueFilter, string, string | undefined, React.ReactNode][]).map(([v, text, tone, icon]) => (
            <Check key={v} on={filter.due.includes(v)} tone={tone} onChange={() => set((f) => ({ ...f, due: flip(f.due, v) }))} icon={icon}>{text}</Check>
          ))}
        </Group>

        <Group name="Labels">
          <Check on={filter.noLabels} onChange={() => set((f) => ({ ...f, noLabels: !f.noLabels }))} icon={<IconTag size={18} />}>No labels</Check>
          {labels.map((l) => (
            <Check key={l.id} on={filter.labels.includes(l.id)} onChange={() => set((f) => ({ ...f, labels: flip(f.labels, l.id) }))}>
              <span className={`lbl lc-${l.color} lh-${hueOf(l.color)}`}>{l.name || " "}</span>
            </Check>
          ))}
        </Group>

        <Group name="Activity">
          {([
            ["week", "Changed in the last week"],
            ["2weeks", "Changed in the last two weeks"],
            ["4weeks", "Changed in the last four weeks"],
            ["quiet", "Not changed in the last four weeks"],
          ] as [ActivityFilter, string][]).map(([v, text]) => (
            <Check key={v} on={filter.activity.includes(v)} onChange={() => set((f) => ({ ...f, activity: flip(f.activity, v) }))}>{text}</Check>
          ))}
        </Group>
      </Popover>
      {n > 0 && <IconButton label="Clear filter" icon={<IconClose size={16} />} onClick={() => setFilter(boardId, EMPTY_FILTER)} />}
    </span>
  );
}

function Group({ name, children }: { name: string; children: React.ReactNode }) {
  return <div className="bd-pick" role="group" aria-label={name}><p className="ui-row-label">{name}</p>{children}</div>;
}

function Check({ on, onChange, icon, tone, children }: { on: boolean; onChange: () => void; icon?: React.ReactNode; tone?: string; children: React.ReactNode }) {
  return (
    <label className="ui-row" data-plain="" data-tone={tone}>
      <input type="checkbox" className="bd-check" checked={on} onChange={onChange} />
      {icon && <span className="bd-pick-icon">{icon}</span>}
      <span className="ui-row-text"><span>{children}</span></span>
    </label>
  );
}
