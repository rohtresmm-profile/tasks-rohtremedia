"use client";

// Card quick-edit (phase 4.5C), like Trello's: the card's title becomes
// editable in place with a Save button, and a menu of actions opens next to
// it. Labels, members, cover, dates, move, copy and delete each open in one
// popup, always in the same place: beside the menu, level with its top.
// Esc or one click outside closes that popup first, then quick edit.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { renameCard, setCardArchived } from "@/app/(app)/b/actions";
import {
  IconArchive, IconCalendar, IconCopy, IconImage, IconLink, IconMove, IconPeople, IconSlate, IconTag, IconTrash,
} from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { EDGE, OverlayPortal, POP_OUT } from "@/components/ui/core/floating";
import { Popover } from "@/components/ui/core/popover";
import { Row } from "@/components/ui/core/row";
import { Toast } from "@/components/ui/core/toast";
import type { BoardLabel } from "@/lib/labels";
import { CopyPicker, CoverPicker, DuePicker, LabelPicker, MemberPicker, MovePicker } from "./card-pickers";
import { DeleteCardConfirm } from "./delete-card";

export type QuickCard = {
  id: string;
  number: number;
  code: string; // TFV-042
  title: string; // title A (what this menu edits)
  labelIds: string[];
  memberIds: string[];
  due: string | null;
  cover: "a" | "b" | "c" | null;
};

type Sub = "labels" | "members" | "cover" | "dates" | "move" | "copy" | "delete";
// Labels and the delete question bring their own heading.
const SUB_TITLE: Partial<Record<Sub, string>> = { members: "Members", cover: "Cover", dates: "Dates", move: "Move card", copy: "Copy card" };
const SUB_ROWS: { key: Sub; label: string; icon: React.ReactNode }[] = [
  { key: "labels", label: "Edit labels", icon: <IconTag size={18} /> },
  { key: "members", label: "Change members", icon: <IconPeople size={18} /> },
  { key: "cover", label: "Change cover", icon: <IconImage size={18} /> },
  { key: "dates", label: "Edit dates", icon: <IconCalendar size={18} /> },
  { key: "move", label: "Move", icon: <IconMove size={18} /> },
  { key: "copy", label: "Copy card", icon: <IconCopy size={18} /> },
];
const GAP = 8;

type Props = {
  canManage?: boolean; // managers and admins may delete cards for good
  card: QuickCard;
  rect: DOMRect;
  boardId: string;
  boardCode: string;
  labels: BoardLabel[];
  people: { id: string; name: string }[];
  canEdit: boolean;
  onClose: () => void;
};

export function QuickEdit(props: Props) {
  return <OverlayPortal><QuickBody {...props} /></OverlayPortal>;
}

function QuickBody({ card, rect, boardId, boardCode, labels, people, canEdit, canManage = false, onClose }: Props) {
  const [title, setTitle] = useState(card.title);
  const [sub, setSub] = useState<{ key: Sub; el: HTMLElement } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [saving, setSaving] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<HTMLDivElement | null>(null);
  const [spot, setSpot] = useState<{ side: "right" | "left"; left: number; top: number; cardTop: number } | null>(null);

  // Closing: fade out first, then tell the board.
  const [closing, setClosing] = useState(false);
  const done = useRef(onClose);
  useEffect(() => { done.current = onClose; });
  const close = useCallback(() => setClosing(true), []);
  useEffect(() => {
    if (!closing) return;
    const t = window.setTimeout(() => done.current(), POP_OUT);
    return () => window.clearTimeout(t);
  }, [closing]);

  // The menu sits right of the card, or left when there is no room, and both stay inside the window.
  useLayoutEffect(() => {
    if (!menu) return;
    const place = () => {
      const fit = (height: number) => Math.max(EDGE, Math.min(rect.top, window.innerHeight - EDGE - height));
      const right = rect.right + GAP + menu.offsetWidth <= window.innerWidth - EDGE;
      setSpot({
        side: right ? "right" : "left",
        left: right ? rect.right + GAP : Math.max(EDGE, rect.left - GAP - menu.offsetWidth),
        top: fit(menu.offsetHeight),
        cardTop: fit(box.current?.offsetHeight ?? 0),
      });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [menu, rect]);

  useEffect(() => {
    area.current?.focus({ preventScroll: true });
    area.current?.select();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || sub) return; // an open popup closes itself first
      e.preventDefault();
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sub, close]);
  useEffect(() => {
    if (!msg?.ok) return;
    const t = window.setTimeout(() => setMsg(null), 2600);
    return () => window.clearTimeout(t);
  }, [msg]);

  const ok = (text: string) => setMsg({ ok: true, text });
  const bad = (text: string) => setMsg({ ok: false, text });
  const okAndShut = (text: string) => { ok(text); setSub(null); };

  function save() {
    const t = title.replace(/\s+/g, " ").trim();
    if (!t || t === card.title) return close();
    setSaving(true);
    start(async () => {
      const r = await renameCard(card.id, t);
      setSaving(false);
      if (!r.ok) return bad(r.error);
      close();
    });
  }
  async function copyLink() {
    try { await navigator.clipboard.writeText(`${window.location.origin}/b/${boardCode}?card=${card.number}`); ok("Card link copied."); }
    catch { bad("Could not copy the link."); }
  }
  function archive() {
    start(async () => {
      const r = await setCardArchived(card.id, true);
      if (!r.ok) return bad(r.error);
      close();
    });
  }
  // Up and down move through the menu, as in every other menu.
  function onMenuKey(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const rows = [...e.currentTarget.querySelectorAll<HTMLElement>(".ui-row:not(:disabled)")];
    const at = rows.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    e.preventDefault();
    rows[(at + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length].focus();
  }

  // One click outside closes one thing: remember if a popup was open when the mouse went down.
  const hadSub = useRef(false);
  const open = (key: Sub) => (e: React.MouseEvent<HTMLElement>) => setSub({ key, el: e.currentTarget });
  const place = spot && ({
    "--x": `${rect.left}px`, "--y": `${spot.cardTop}px`, "--w": `${rect.width}px`, "--menu-x": `${spot.left}px`, "--menu-y": `${spot.top}px`,
  } as React.CSSProperties);

  return (
    <div className="bd-qe" role="dialog" aria-label={`Quick edit ${card.code}`} data-ui-box="" data-status={closing ? "close" : spot ? "open" : "initial"} style={place ?? undefined}>
      <div className="bd-qe-scrim" onPointerDown={() => { hadSub.current = Boolean(sub); }} onClick={() => { if (!hadSub.current) close(); }} />
      <div ref={box} className="bd-qe-card">
        <div className="bd-qe-title">
          <textarea
            ref={area}
            value={title}
            maxLength={100}
            readOnly={!canEdit}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); save(); } }}
            aria-label="Card title"
          />
          <span>{card.code}</span>
        </div>
        {canEdit && <Button kind="primary" size="sm" loading={saving} disabled={pending} onClick={save}>Save</Button>}
      </div>

      <div ref={setMenu} className="bd-qe-menu" data-side={spot?.side} role="group" aria-label="Card actions" onKeyDown={onMenuKey}>
        <Row icon={<IconSlate size={18} />} href={`/b/${boardCode}?card=${card.number}`} onClick={close}>Open card</Row>
        {canEdit && SUB_ROWS.map((r) => <Row key={r.key} icon={r.icon} open={sub?.key === r.key} disabled={pending} onClick={open(r.key)}>{r.label}</Row>)}
        <Row icon={<IconLink size={18} />} disabled={pending} onClick={() => void copyLink()}>Copy link</Row>
        {canEdit && <Row icon={<IconArchive size={18} />} disabled={pending} onClick={archive}>Archive</Row>}
        {canEdit && canManage && (
          <>
            <div className="ui-row-line" role="separator" />
            <Row icon={<IconTrash size={18} />} danger open={sub?.key === "delete"} disabled={pending} onClick={open("delete")}>Delete</Row>
          </>
        )}
      </div>

      {sub && menu && (
        <Popover key={sub.key} anchor={sub.el} alignTo={menu} side={spot?.side} title={SUB_TITLE[sub.key]} label={sub.key === "labels" ? "Labels" : "Delete card"} onClose={() => setSub(null)}>
          {sub.key === "labels" && <LabelPicker cardId={card.id} boardId={boardId} labels={labels} selected={card.labelIds} onDone={ok} onFail={bad} />}
          {sub.key === "members" && <MemberPicker cardId={card.id} people={people} selected={card.memberIds} onDone={ok} onFail={bad} />}
          {sub.key === "cover" && <CoverPicker cardId={card.id} current={card.cover} onDone={ok} onFail={bad} />}
          {sub.key === "dates" && <DuePicker cardId={card.id} due={card.due} onDone={okAndShut} onFail={bad} />}
          {sub.key === "move" && <MovePicker cardId={card.id} boardId={boardId} onDone={(t) => { ok(t); close(); }} onFail={bad} />}
          {sub.key === "copy" && <CopyPicker cardId={card.id} boardId={boardId} title={card.title} onDone={okAndShut} onFail={bad} />}
          {sub.key === "delete" && <DeleteCardConfirm cardId={card.id} code={card.code} onDeleted={close} onError={bad} />}
        </Popover>
      )}
      <Toast kind={msg?.ok === false ? "bad" : "ok"} text={msg?.text ?? null} onClose={() => setMsg(null)} />
    </div>
  );
}
