"use client";

// Pickers used by the card quick-edit menu and the opened card (phase 4.5C):
// labels, members, cover, due date, move and copy. Each saves straight away
// (the database checks permissions again) and refreshes the board.
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  copyCardTo, loadTargets, moveCardTo, setCardLabel, setCardMember, setCover, setDue, type MoveTarget,
} from "@/app/(app)/b/card-actions";
import { createLabel } from "@/app/(app)/b/menu-actions";
import { Avatar } from "@/components/brand";
import { IconCheck } from "@/components/icons";
import { Select } from "@/components/ui/select";
import { istParts, istToIso } from "@/lib/due";
import { LABEL_COLORS, type BoardLabel, type LabelColor } from "@/lib/labels";

type Done = (message: string) => void;
type Fail = (message: string) => void;

function useAct(onDone: Done, onFail: Fail) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) =>
    start(async () => {
      const r = await fn();
      if (r.ok) onDone(ok);
      else onFail(r.error ?? "Something went wrong.");
      router.refresh();
    });
  return { pending, act, router, start };
}

// ---------------------------------------------------------------- labels
export function LabelPicker({ cardId, boardId, labels, selected, onDone, onFail }: {
  cardId: string; boardId: string; labels: BoardLabel[]; selected: string[]; onDone: Done; onFail: Fail;
}) {
  const { pending, act, router, start } = useAct(onDone, onFail);
  const [on, setOn] = useState(new Set(selected));
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState<LabelColor>("green");
  return (
    <div className="pk">
      <p className="pk-title">Labels</p>
      {labels.length === 0 && !adding && <p className="pk-empty">This board has no labels yet.</p>}
      <ul className="pk-labels">
        {labels.map((l) => {
          const checked = on.has(l.id);
          return (
            <li key={l.id}>
              <button type="button" className={`pk-label label-${l.color}${checked ? " is-on" : ""}`} aria-pressed={checked} disabled={pending}
                onClick={() => {
                  const next = new Set(on);
                  if (checked) next.delete(l.id); else next.add(l.id);
                  setOn(next);
                  act(() => setCardLabel(cardId, l.id, !checked), "Labels saved.");
                }}>
                <span>{l.name || LABEL_COLORS.find((c) => c.id === l.color)?.name}</span>
                {checked && <IconCheck size={14} />}
              </button>
            </li>
          );
        })}
      </ul>
      {adding ? (
        <div className="pk-new">
          <input value={name} maxLength={40} placeholder="Label name (optional)" aria-label="Label name" onChange={(e) => setName(e.target.value)} />
          <div className="pk-colors">
            {LABEL_COLORS.map((c) => (
              <button key={c.id} type="button" className={`pk-color label-${c.id}${color === c.id ? " is-on" : ""}`} aria-label={c.name} aria-pressed={color === c.id} onClick={() => setColor(c.id)} />
            ))}
          </div>
          <div className="pk-row">
            <button type="button" className="btn btn-dark btn-sm" disabled={pending}
              onClick={() => start(async () => {
                const r = await createLabel(boardId, name, color);
                if (!r.ok) return onFail(r.error);
                await setCardLabel(cardId, r.label.id, true);
                setOn(new Set([...on, r.label.id]));
                setAdding(false); setName("");
                onDone("Label created and added.");
                router.refresh();
              })}>Create</button>
            <button type="button" className="btn-text btn-text-plain" onClick={() => setAdding(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-light btn-sm pk-wide" onClick={() => setAdding(true)}>Create a new label</button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- members
export function MemberPicker({ cardId, people, selected, onDone, onFail }: {
  cardId: string; people: { id: string; name: string }[]; selected: string[]; onDone: Done; onFail: Fail;
}) {
  const { pending, act } = useAct(onDone, onFail);
  const [on, setOn] = useState(new Set(selected));
  const [q, setQ] = useState("");
  const shown = people.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="pk">
      <p className="pk-title">Members</p>
      <input className="pk-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search board members" aria-label="Search board members" />
      {people.length === 0 && <p className="pk-empty">Nobody is on this board yet. Add people with Share.</p>}
      <ul className="pk-people">
        {shown.map((p) => {
          const checked = on.has(p.id);
          return (
            <li key={p.id}>
              <button type="button" className={checked ? "is-on" : ""} aria-pressed={checked} disabled={pending}
                onClick={() => {
                  const next = new Set(on);
                  if (checked) next.delete(p.id); else next.add(p.id);
                  setOn(next);
                  act(() => setCardMember(cardId, p.id, !checked), "Members saved.");
                }}>
                <Avatar name={p.name} size={26} />
                <span>{p.name}</span>
                {checked && <IconCheck size={14} />}
              </button>
            </li>
          );
        })}
      </ul>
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
      <p className="pk-note">The cover is the chosen thumbnail. Thumbnail images arrive with file uploads (phase 5); you can already pick which one ships.</p>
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
export function DuePicker({ cardId, due, onDone, onFail }: {
  cardId: string; due: string | null; onDone: Done; onFail: Fail;
}) {
  const { pending, act } = useAct(onDone, onFail);
  const start = due ? istParts(due) : { date: "", time: "18:00" };
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(start.time);
  return (
    <div className="pk">
      <p className="pk-title">Due date</p>
      <div className="pk-dates">
        <label><span>Date</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label><span>Time (India)</span><input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
      </div>
      <div className="pk-row">
        <button type="button" className="btn btn-dark btn-sm" disabled={pending || !date}
          onClick={() => {
            const iso = istToIso(date, time || "18:00");
            if (!iso) return onFail("Pick a valid date and time.");
            act(() => setDue(cardId, iso), "Due date saved.");
          }}>Save</button>
        {due && <button type="button" className="btn-text btn-text-plain" disabled={pending} onClick={() => act(() => setDue(cardId, null), "Due date removed.")}>Remove</button>}
      </div>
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
      {!targets ? <p className="pk-empty">Loading…</p> : (
        <>
          <Where targets={targets} boardId={boardId} setBoardId={setBoardId} listId={listId} setListId={setListId} />
          {boardId !== here && <p className="pk-note">On another board the card gets that board&apos;s next number, and drops labels and members that do not belong there.</p>}
          <button type="button" className="btn btn-primary btn-sm pk-wide" disabled={pending || !listId}
            onClick={() => start(async () => {
              const r = await moveCardTo(cardId, listId);
              if (!r.ok) return onFail(r.error);
              onDone("Card moved.");
              if (boardId !== here) router.push(`/b/${r.code}?card=${r.number}`);
              else router.refresh();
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
  const { pending, router, start } = useAct(onDone, onFail);
  const [boardId, setBoardId] = useState(here);
  const [listId, setListId] = useState("");
  const [name, setName] = useState(title);
  return (
    <div className="pk">
      <p className="pk-title">Copy card</p>
      <span className="pk-field-label">Title</span>
      <textarea className="pk-area" rows={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} aria-label="Title of the copy" />
      <p className="pk-note">Copies the titles, description, script and due date. Never files, links or the publish state.</p>
      {!targets ? <p className="pk-empty">Loading…</p> : (
        <>
          <Where targets={targets} boardId={boardId} setBoardId={setBoardId} listId={listId} setListId={setListId} normalOnly />
          <button type="button" className="btn btn-primary btn-sm pk-wide" disabled={pending || !listId || !name.trim()}
            onClick={() => start(async () => {
              const r = await copyCardTo(cardId, listId, name);
              if (!r.ok) return onFail(r.error);
              onDone(`Copied as ${r.code}-${String(r.number).padStart(3, "0")}.`);
              router.refresh();
            })}>Create card</button>
        </>
      )}
    </div>
  );
}
