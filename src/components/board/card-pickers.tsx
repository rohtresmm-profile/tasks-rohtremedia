"use client";

// Pickers used by the card quick-edit menu and the opened card (phase 4.5C):
// labels, members, cover, due date, move and copy. Each saves straight away
// (the database checks permissions again) and refreshes the board.
import { useRouter } from "next/navigation";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { useEffect, useState, useTransition } from "react";
import {
  copyCardTo, loadTargets, moveCardTo, setCardDates, setCardMember, setCover, setDue, type MoveTarget,
} from "@/app/(app)/b/card-actions";
import { Avatar } from "@/components/brand";
import { IconCheck } from "@/components/icons";
import { Select } from "@/components/ui/select";
import { DateCalendar } from "@/components/ui/date-calendar";
import type { BoardLabel } from "@/lib/labels";
import { LabelsPanel } from "./labels-panel";
import type { DateMore } from "@/lib/due";

type Done = (message: string) => void;
type Fail = (message: string) => void;

function useAct(onDone: Done, onFail: Fail) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) =>
    start(async () => {
      const r = await fn();
      if (r.ok) onDone(ok); // the action refreshed the page already
      else { onFail(r.error ?? "Something went wrong."); router.refresh(); }
    });
  return { pending, act, router, start };
}

// ---------------------------------------------------------------- labels
// Phase 4.7A: the full Labels popup (search, edit, colour grid, delete with
// Undo, colourblind mode) lives in labels-panel.tsx.
export function LabelPicker({ cardId, boardId, labels, selected, onDone, onFail }: {
  cardId: string; boardId: string; labels: BoardLabel[]; selected: string[]; onDone: Done; onFail: Fail;
}) {
  return <LabelsPanel cardId={cardId} boardId={boardId} labels={labels} selected={selected} canEdit onDone={onDone} onFail={onFail} />;
}

// ---------------------------------------------------------------- members
export function MemberPicker({ cardId, people, selected, onDone, onFail }: {
  cardId: string; people: { id: string; name: string }[]; selected: string[]; onDone: Done; onFail: Fail;
}) {
  // Trello-style: search, then "Card members" (on this card) and "Board members" (the rest).
  // Click a person to add or remove them; the list moves them between the two groups.
  const { act } = useAct(onDone, onFail);
  const [on, setOn] = useState(new Set(selected));
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const match = people.filter((p) => p.name.toLowerCase().includes(needle));
  const onCard = match.filter((p) => on.has(p.id));
  const rest = match.filter((p) => !on.has(p.id));
  const toggle = (id: string) => {
    const checked = on.has(id);
    const next = new Set(on);
    if (checked) next.delete(id); else next.add(id);
    setOn(next);
    // Optimistic: the tick changes at once; if the server says no, it flips back.
    act(async () => {
      const r = await setCardMember(cardId, id, !checked);
      if (!r.ok) setOn((cur) => { const back = new Set(cur); if (checked) back.add(id); else back.delete(id); return back; });
      return r;
    }, checked ? "Removed from the card." : "Added to the card.");
  };
  const row = (p: { id: string; name: string }) => (
    <li key={p.id}>
      <button type="button" className={`pm-row${on.has(p.id) ? " is-on" : ""}`} aria-pressed={on.has(p.id)} data-no-loader
        title={on.has(p.id) ? `Remove ${p.name} from this card` : `Add ${p.name} to this card`} onClick={() => toggle(p.id)}>
        <Avatar name={p.name} size={32} />
        <span className="pm-name">{p.name}</span>
        {on.has(p.id) && <IconCheck size={15} />}
      </button>
    </li>
  );
  return (
    <div className="pk pm">
      <p className="pk-title">Members</p>
      <input className="pk-search" value={q} autoFocus onChange={(e) => setQ(e.target.value)} placeholder="Search members" aria-label="Search members" />
      {people.length === 0 && <p className="pk-empty">Nobody is on this board yet. Add people with Share.</p>}
      {onCard.length > 0 && (
        <>
          <p className="pm-head">Card members</p>
          <ul className="pm-list">{onCard.map(row)}</ul>
        </>
      )}
      {rest.length > 0 && (
        <>
          <p className="pm-head">Board members</p>
          <ul className="pm-list">{rest.map(row)}</ul>
        </>
      )}
      {people.length > 0 && match.length === 0 && <p className="pk-empty">Nobody matches.</p>}
    </div>
  );
}

// ---------------------------------------------------------------- cover
export function CoverPicker({ cardId, current, onDone, onFail }: {
  cardId: string; current: "a" | "b" | "c" | null; onDone: Done; onFail: Fail;
}) {
  const { pending, act } = useAct(onDone, onFail);
  return (
    <div className="pk">
      <p className="pk-title">Cover</p>
      <p className="pk-note">The cover is the thumbnail that ships. Upload thumbnails A, B and C in the card, then pick one here.</p>
      <div className="pk-covers">
        {(["a", "b", "c"] as const).map((o) => (
          <button key={o} type="button" className={`pk-cover${current === o ? " is-on" : ""}`} disabled={pending} aria-pressed={current === o}
            onClick={() => act(() => setCover(cardId, o), `Thumbnail ${o.toUpperCase()} is now the cover.`)}>
            {o.toUpperCase()}
          </button>
        ))}
      </div>
      {current && <button type="button" className="btn-text btn-text-plain" disabled={pending} onClick={() => act(() => setCover(cardId, null), "Cover removed.")}>Remove cover</button>}
    </div>
  );
}

// ---------------------------------------------------------------- due date
export function DuePicker({ cardId, due, more, onDone, onFail }: {
  cardId: string; due: string | null; onDone: Done; onFail: Fail;
  more?: DateMore; // the card window passes start date, repeat and reminder (2026-12-17)
}) {
  const { pending, act } = useAct(onDone, onFail);
  return (
    <div className="pk pk-dc">
      <p className="pk-title">Dates</p>
      <DateCalendar
        value={due}
        busy={pending}
        more={more}
        onSave={(iso, m) => (m
          ? act(() => setCardDates(cardId, iso, m), "Dates saved.")
          : iso && act(() => setDue(cardId, iso), "Due date saved."))}
        onRemove={() => (more
          ? act(() => setCardDates(cardId, null, { start: null, repeat: "never", reminder: more.reminder }), "Dates removed.")
          : act(() => setDue(cardId, null), "Due date removed."))}
      />
    </div>
  );
}

// ---------------------------------------------------------------- move and copy
function useTargets() {
  const [targets, setTargets] = useState<MoveTarget[] | null>(null);
  useEffect(() => { void loadTargets().then(setTargets); }, []);
  return targets;
}

function Where({ targets, boardId, setBoardId, listId, setListId, normalOnly }: {
  targets: MoveTarget[]; boardId: string; setBoardId: (v: string) => void; listId: string; setListId: (v: string) => void; normalOnly?: boolean;
}) {
  const board = targets.find((t) => t.id === boardId);
  return (
    <>
      <span className="pk-field-label">Board</span>
      <Select ariaLabel="Board" value={boardId} className="rt-block" size="sm"
        options={targets.map((t) => ({ value: t.id, label: t.name, hint: t.code }))}
        onChange={(v) => { setBoardId(v); setListId(""); }} />
      <span className="pk-field-label">List</span>
      <Select ariaLabel="List" value={listId} placeholder="Pick a list…" className="rt-block" size="sm"
        options={(board?.lists ?? []).map((l) => ({
          value: l.id, label: l.name,
          hint: l.kind === "ready" ? "Complete cards only" : l.kind === "done" ? "Managers only" : undefined,
          disabled: normalOnly && l.kind !== "normal",
        }))}
        onChange={setListId} />
    </>
  );
}

export function MovePicker({ cardId, boardId: here, onDone, onFail }: {
  cardId: string; boardId: string; onDone: Done; onFail: Fail;
}) {
  const targets = useTargets();
  const { pending, router, start } = useAct(onDone, onFail);
  const [boardId, setBoardId] = useState(here);
  const [listId, setListId] = useState("");
  return (
    <div className="pk">
      <p className="pk-title">Move card</p>
      {!targets ? <SkeletonRows rows={2} lines={1} label="Loading boards" /> : (
        <>
          <Where targets={targets} boardId={boardId} setBoardId={setBoardId} listId={listId} setListId={setListId} />
          {boardId !== here && <p className="pk-note">On another board the card gets that board&apos;s next number, and drops labels and members that do not belong there.</p>}
          <button type="button" className="btn btn-primary btn-sm pk-wide" disabled={pending || !listId}
            onClick={() => start(async () => {
              const r = await moveCardTo(cardId, listId);
              if (!r.ok) return onFail(r.error);
              onDone("Card moved.");
              if (boardId !== here) router.push(`/b/${r.code}?card=${r.number}`);
            })}>Move</button>
        </>
      )}
    </div>
  );
}

export function CopyPicker({ cardId, boardId: here, title, onDone, onFail }: {
  cardId: string; boardId: string; title: string; onDone: Done; onFail: Fail;
}) {
  const targets = useTargets();
  const { pending, start } = useAct(onDone, onFail);
  const [boardId, setBoardId] = useState(here);
  const [listId, setListId] = useState("");
  const [name, setName] = useState(title);
  return (
    <div className="pk">
      <p className="pk-title">Copy card</p>
      <span className="pk-field-label">Title</span>
      <textarea className="pk-area" rows={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} aria-label="Title of the copy" />
      <p className="pk-note">Copies the titles, description, script and due date. Never files, links or the publish state.</p>
      {!targets ? <SkeletonRows rows={2} lines={1} label="Loading boards" /> : (
        <>
          <Where targets={targets} boardId={boardId} setBoardId={setBoardId} listId={listId} setListId={setListId} normalOnly />
          <button type="button" className="btn btn-primary btn-sm pk-wide" disabled={pending || !listId || !name.trim()}
            onClick={() => start(async () => {
              const r = await copyCardTo(cardId, listId, name);
              if (!r.ok) return onFail(r.error);
              onDone(`Copied as ${r.code}-${String(r.number).padStart(3, "0")}.`);
            })}>Create card</button>
        </>
      )}
    </div>
  );
}
