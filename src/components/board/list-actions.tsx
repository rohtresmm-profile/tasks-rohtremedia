"use client";

// "List actions" menu (phase 4.6A), opened from a list's ⋯ button. Trello's
// layout, our look and our rules: Add card, Copy list, Move list, Pin list,
// Rename, Ready/Done flags, Change list colour, Sort (once), Archive.
// Skipped on purpose: automation rules, "set list limit", Watch.
// Rendered in <body> so the board's scrolling never cuts it off.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { createPortal } from "react-dom";
import { loadTargets, type MoveTarget } from "@/app/(app)/b/card-actions";
import { copyList, moveListTo, setListColor, setListPinned, sortList } from "@/app/(app)/b/phase46-actions";
import { IconBack, IconCheck, IconClose, IconMore, IconPlus, IconCopy, IconMove, IconKeep, IconPencil } from "@/components/icons";
import { Select } from "@/components/ui/select";
import { LABEL_COLORS } from "@/lib/labels";

type Kind = "normal" | "ready" | "done";
type Run = (fn: () => Promise<{ ok: boolean; error?: string }>, okText?: string) => void;
type View = "menu" | "copy" | "move";

export function ListActions({
  list, boardId, index, canManage, canEdit, onAddCard, onRename, onKind, onArchive, run,
}: {
  list: { id: string; name: string; kind: Kind; color: string | null; pinned: boolean };
  boardId: string;
  index: number;
  canManage: boolean;
  canEdit: boolean;
  onAddCard: () => void;
  onRename: () => void;
  onKind: (k: Kind) => void;
  onArchive: () => void;
  run: Run;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("menu");
  const [pos, setPos] = useState<{ left: number; top: number; maxHeight: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  // copy and move forms
  const [copyName, setCopyName] = useState(list.name);
  const [targets, setTargets] = useState<MoveTarget[] | null>(null);
  const [toBoard, setToBoard] = useState(boardId);
  const [toIndex, setToIndex] = useState(String(index));

  // Keep the whole menu inside the window: open under the button when it fits,
  // otherwise slide up; if it is taller than the window it scrolls inside.
  const place = useCallback(() => {
    if (!btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const edge = 12;
    const natural = pop.current?.scrollHeight ?? 0;
    const height = Math.min(natural || 620, vh - edge * 2);
    const below = r.bottom + 6;
    const top = below + height <= vh - edge ? below : Math.max(edge, vh - edge - height);
    setPos({ left: Math.max(edge, Math.min(r.left, vw - 300 - edge)), top, maxHeight: vh - edge - top });
  }, []);
  const placed = Boolean(pos);
  useLayoutEffect(() => { if (open) place(); }, [open, view, placed, place]);
  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      const t = e.target as Node;
      if (btn.current?.contains(t) || pop.current?.contains(t) || (t instanceof Element && t.closest(".rt-options"))) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(".rt-options")) return;
      if (view !== "menu") setView("menu"); else { setOpen(false); btn.current?.focus(); }
    };
    document.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKey);
    setTimeout(() => pop.current?.querySelector<HTMLElement>("button, input")?.focus(), 0);
    return () => { document.removeEventListener("mousedown", close); window.removeEventListener("keydown", onKey); };
  }, [open, view]);
  useEffect(() => {
    if (view === "move" && !targets) void loadTargets().then(setTargets);
  }, [view, targets]);

  if (!canEdit && !canManage) return null;
  const done = (fn: () => void) => { setOpen(false); setView("menu"); fn(); };
  const board = targets?.find((t) => t.id === toBoard);
  const slots = board ? board.lists.filter((l) => l.id !== list.id).length + 1 : 1;

  return (
    <>
      <button ref={btn} type="button" className="icon-btn" aria-label={`${list.name} list actions`} aria-expanded={open}
        onClick={() => { setOpen((v) => !v); setView("menu"); }}>
        <IconMore size={16} />
      </button>
      {open && pos && createPortal(
        <div ref={pop} className="la" role="dialog" aria-label="List actions" style={{ left: pos.left, top: pos.top, maxHeight: pos.maxHeight }}>
          <header className="la-head">
            {view !== "menu"
              ? <button type="button" className="icon-btn" aria-label="Back" onClick={() => setView("menu")}><IconBack size={16} /></button>
              : <span className="la-space" />}
            <h3>{view === "copy" ? "Copy list" : view === "move" ? "Move list" : "List actions"}</h3>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => setOpen(false)}><IconClose size={16} /></button>
          </header>

          {view === "menu" && (
            <div className="la-body">
              {canEdit && list.kind === "normal" && <button type="button" className="la-item" onClick={() => done(onAddCard)}><IconPlus size={16} /> Add card</button>}
              {canManage && <button type="button" className="la-item" onClick={() => setView("copy")}><IconCopy size={16} /> Copy list</button>}
              {canManage && <button type="button" className="la-item" onClick={() => setView("move")}><IconMove size={16} /> Move list</button>}
              {canManage && (
                <button type="button" className="la-item" onClick={() => done(() => run(() => setListPinned(list.id, !list.pinned), list.pinned ? "List unpinned." : "List pinned to the left."))}>
                  <IconKeep size={16} /> {list.pinned ? "Unpin list" : "Pin list"} <small>{list.pinned ? "" : "stays at the left while you scroll"}</small>
                </button>
              )}
              {canManage && <button type="button" className="la-item" onClick={() => done(onRename)}><IconPencil size={16} /> Rename list</button>}

              {canManage && (
                <>
                  <p className="la-label">Change list colour</p>
                  <div className="la-colors">
                    {LABEL_COLORS.map((c) => (
                      <button key={c.id} type="button" className={`la-color lc-${c.id}${list.color === c.id ? " is-on" : ""}`} aria-label={c.name} aria-pressed={list.color === c.id}
                        onClick={() => run(() => setListColor(list.id, c.id))}>
                        {list.color === c.id && <IconCheck size={14} />}
                      </button>
                    ))}
                  </div>
                  <button type="button" className="btn btn-light btn-sm la-wide" disabled={!list.color} onClick={() => run(() => setListColor(list.id, null))}>
                    <IconClose size={14} /> Remove colour
                  </button>
                </>
              )}

              {canEdit && (
                <>
                  <p className="la-label">Sort this list once by</p>
                  <div className="la-sort">
                    <button type="button" className="la-item" onClick={() => done(() => run(() => sortList(list.id, "name"), "Sorted by name."))}>Name (A to Z)</button>
                    <button type="button" className="la-item" onClick={() => done(() => run(() => sortList(list.id, "due"), "Sorted by due date."))}>Due date (soonest first)</button>
                    <button type="button" className="la-item" onClick={() => done(() => run(() => sortList(list.id, "created"), "Sorted by date created."))}>Date created (newest first)</button>
                  </div>
                </>
              )}

              {canManage && (
                <>
                  <p className="la-label">Workflow</p>
                  {list.kind !== "ready" && <button type="button" className="la-item" onClick={() => done(() => onKind("ready"))}>Make this the Ready list</button>}
                  {list.kind !== "done" && <button type="button" className="la-item" onClick={() => done(() => onKind("done"))}>Make this the Done list</button>}
                  {list.kind !== "normal" && <button type="button" className="la-item" onClick={() => done(() => onKind("normal"))}>Make it a normal list</button>}
                  <div className="la-sep" />
                  <button type="button" className="la-item is-danger" onClick={() => done(onArchive)}>Archive this list</button>
                </>
              )}
            </div>
          )}

          {view === "copy" && (
            <div className="la-body la-form">
              <label className="pk-field-label" htmlFor={`copy-${list.id}`}>Name</label>
              <input id={`copy-${list.id}`} className="pk-search" value={copyName} maxLength={60} onChange={(e) => setCopyName(e.target.value)} />
              <p className="pk-note">Copies the cards&apos; titles, description, script, due date, labels and checklists. Never files, links, members, publish state or expiry dates.</p>
              <button type="button" className="btn btn-primary btn-sm la-wide" disabled={!copyName.trim()}
                onClick={() => done(() => run(() => copyList(list.id, copyName), "List copied."))}>Create list</button>
            </div>
          )}

          {view === "move" && (
            <div className="la-body la-form">
              {!targets ? <SkeletonRows rows={2} lines={1} label="Loading boards" /> : (
                <>
                  <span className="pk-field-label">Board</span>
                  <Select ariaLabel="Board" size="sm" className="rt-block" value={toBoard}
                    options={targets.map((t) => ({ value: t.id, label: t.name, hint: t.code }))}
                    onChange={(v) => { setToBoard(v); setToIndex("0"); }} />
                  <span className="pk-field-label">Position</span>
                  <Select ariaLabel="Position" size="sm" className="rt-block" value={toIndex}
                    options={Array.from({ length: slots }, (_, i) => ({ value: String(i), label: String(i + 1), hint: i === index && toBoard === boardId ? "current" : undefined }))}
                    onChange={setToIndex} />
                  {toBoard !== boardId && <p className="pk-note">Cards move with the list and get the other board&apos;s card numbers; labels and members that do not belong there are dropped. You need to be a manager on both boards.</p>}
                  <button type="button" className="btn btn-primary btn-sm la-wide"
                    onClick={() => done(() => run(async () => {
                      const r = await moveListTo(list.id, toBoard, Number(toIndex));
                      if (r.ok && toBoard !== boardId) window.location.assign(`/b/${r.code}`);
                      return r;
                    }, "List moved."))}>Move</button>
                </>
              )}
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
