"use client";

// "List actions" menu (phase 4.6A), opened from a list's ⋯ button: Add card,
// Copy list, Move list, Pin, Rename, list colour, sort once, workflow (Ready,
// Done, normal), Archive. Longer choices open as a second screen inside the
// same menu, so it stays short and never runs off the window.
// Skipped on purpose: automation rules, "set list limit", Watch.
import { useEffect, useState } from "react";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { loadTargets, type MoveTarget } from "@/app/(app)/b/card-actions";
import { copyList, moveListTo, setListColor, setListPinned, sortList } from "@/app/(app)/b/phase46-actions";
import {
  IconArchive, IconBoards, IconCheck, IconCopy, IconKeep, IconListView, IconMore, IconMove, IconPalette, IconPencil, IconPlus,
} from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { Menu, MenuItem, MenuLine } from "@/components/ui/core/menu";
import { Row } from "@/components/ui/core/row";
import { Select } from "@/components/ui/core/select";
import { usePopup } from "@/components/ui/core/steps";
import { LABEL_COLORS } from "@/lib/labels";

type Kind = "normal" | "ready" | "done";
type Run = (fn: () => Promise<{ ok: boolean; error?: string }>, okText?: string) => void;
type List = { id: string; name: string; kind: Kind; color: string | null; pinned: boolean };

export function ListActions({
  list, boardId, index, canManage, canEdit, onAddCard, onRename, onKind, onArchive, run,
}: {
  list: List;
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
  if (!canEdit && !canManage) return null;
  return (
    <Menu
      label={`${list.name} list actions`}
      trigger={<button type="button" className="icon-btn" aria-label={`${list.name} list actions`}><IconMore size={16} /></button>}
      steps={{
        copy: { title: "Copy list", content: <CopyList list={list} run={run} /> },
        move: { title: "Move list", content: <MoveList list={list} boardId={boardId} index={index} run={run} /> },
        colour: { title: "List colour", content: <ListColour list={list} run={run} /> },
        sort: { title: "Sort cards once", content: <SortList list={list} run={run} /> },
        kind: { title: "Workflow", content: <ListKind list={list} onKind={onKind} /> },
      }}
    >
      {canEdit && list.kind === "normal" && <MenuItem icon={<IconPlus size={18} />} onSelect={onAddCard}>Add card</MenuItem>}
      {canManage && (
        <>
          <MenuItem icon={<IconPencil size={18} />} onSelect={onRename}>Rename list</MenuItem>
          <MenuItem icon={<IconCopy size={18} />} step="copy">Copy list</MenuItem>
          <MenuItem icon={<IconMove size={18} />} step="move">Move list</MenuItem>
          <MenuItem icon={<IconKeep size={18} />} note={list.pinned ? undefined : "Keeps it on the left"} text={list.pinned ? "Unpin list" : "Pin list"}
            onSelect={() => run(() => setListPinned(list.id, !list.pinned), list.pinned ? "List unpinned." : "List pinned to the left.")}>
            {list.pinned ? "Unpin list" : "Pin list"}
          </MenuItem>
          <MenuLine />
          <MenuItem icon={<IconPalette size={18} />} step="colour">List colour</MenuItem>
        </>
      )}
      {canEdit && <MenuItem icon={<IconListView size={18} />} step="sort">Sort cards</MenuItem>}
      {canManage && (
        <>
          <MenuItem icon={<IconBoards size={18} />} step="kind">Workflow</MenuItem>
          <MenuLine />
          <MenuItem icon={<IconArchive size={18} />} danger onSelect={onArchive}>Archive this list</MenuItem>
        </>
      )}
    </Menu>
  );
}

function CopyList({ list, run }: { list: List; run: Run }) {
  const popup = usePopup();
  const [name, setName] = useState(list.name);
  const submit = () => { if (!name.trim()) return; popup.close(); run(() => copyList(list.id, name), "List copied."); };
  return (
    <form className="bd-form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <label className="ui-field"><span>Name</span><input className="ui-input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
      <p className="ui-help">Copies the cards&apos; titles, description, script, due date, labels and checklists. Never files, links, members, publish state or expiry dates.</p>
      <Button type="submit" kind="primary" size="md" full disabled={!name.trim()}>Create list</Button>
    </form>
  );
}

function MoveList({ list, boardId, index, run }: { list: List; boardId: string; index: number; run: Run }) {
  const popup = usePopup();
  const [targets, setTargets] = useState<MoveTarget[] | null>(null);
  const [toBoard, setToBoard] = useState(boardId);
  const [toIndex, setToIndex] = useState(String(index));
  useEffect(() => { void loadTargets().then(setTargets); }, []);
  if (!targets) return <SkeletonRows rows={2} lines={1} label="Loading boards" />;
  const board = targets.find((t) => t.id === toBoard);
  const slots = board ? board.lists.filter((l) => l.id !== list.id).length + 1 : 1;
  return (
    <div className="bd-form">
      <div className="ui-field">
        <span>Board</span>
        <Select ariaLabel="Board" value={toBoard} options={targets.map((t) => ({ value: t.id, label: t.name, hint: t.code }))}
          onChange={(v) => { setToBoard(v); setToIndex("0"); }} />
      </div>
      <div className="ui-field">
        <span>Position</span>
        <Select ariaLabel="Position" value={toIndex} onChange={setToIndex}
          options={Array.from({ length: slots }, (_, i) => ({ value: String(i), label: String(i + 1), hint: i === index && toBoard === boardId ? "current" : undefined }))} />
      </div>
      {toBoard !== boardId && <p className="ui-help">Cards move with the list and get the other board&apos;s card numbers; labels and members that do not belong there are dropped. You need to be a manager on both boards.</p>}
      <Button kind="primary" size="md" full onClick={() => {
        popup.close();
        run(async () => {
          const r = await moveListTo(list.id, toBoard, Number(toIndex));
          if (r.ok && toBoard !== boardId) window.location.assign(`/b/${r.code}`);
          return r;
        }, "List moved.");
      }}>Move</Button>
    </div>
  );
}

function ListColour({ list, run }: { list: List; run: Run }) {
  return (
    <>
      <div className="bd-swatches">
        {LABEL_COLORS.map((c) => (
          <button key={c.id} type="button" className={`bd-swatch lc-${c.id}`} aria-label={c.name} title={c.name} aria-pressed={list.color === c.id} data-no-loader=""
            onClick={() => run(() => setListColor(list.id, c.id))}>
            {list.color === c.id && <IconCheck size={16} />}
          </button>
        ))}
      </div>
      <Button size="md" full disabled={!list.color} onClick={() => run(() => setListColor(list.id, null))}>Remove colour</Button>
    </>
  );
}

const SORTS = [
  { by: "name", label: "Name", note: "A to Z", done: "Sorted by name." },
  { by: "due", label: "Due date", note: "Soonest first", done: "Sorted by due date." },
  { by: "created", label: "Date created", note: "Newest first", done: "Sorted by date created." },
] as const;
function SortList({ list, run }: { list: List; run: Run }) {
  const popup = usePopup();
  return (
    <div className="bd-rows">
      {SORTS.map((s) => <Row key={s.by} note={s.note} onClick={() => { popup.close(); run(() => sortList(list.id, s.by), s.done); }}>{s.label}</Row>)}
    </div>
  );
}

const KINDS: { kind: Kind; label: string; note: string }[] = [
  { kind: "normal", label: "Normal list", note: "Editors add and move cards freely" },
  { kind: "ready", label: "Ready list", note: "Only complete cards can enter" },
  { kind: "done", label: "Done list", note: "Managers move finished cards here" },
];
function ListKind({ list, onKind }: { list: List; onKind: (k: Kind) => void }) {
  const popup = usePopup();
  return (
    <div className="bd-rows">
      {KINDS.map((k) => (
        <Row key={k.kind} note={k.note} checked={list.kind === k.kind} onClick={() => { popup.close(); if (k.kind !== list.kind) onKind(k.kind); }}>{k.label}</Row>
      ))}
    </div>
  );
}
