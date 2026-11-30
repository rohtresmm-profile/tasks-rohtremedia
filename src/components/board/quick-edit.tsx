"use client";

// Card quick-edit (phase 4.5C), like Trello's: the card's title becomes
// editable in place with a Save button, and a column of actions opens next to
// it: Open card, Edit labels, Change members, Change cover, Edit dates, Move,
// Copy card, Copy link, Archive. Esc closes a sub-menu first, then the menu.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { renameCard, setCardArchived } from "@/app/(app)/b/actions";
import {
  IconArchive, IconCalendar, IconImage, IconLink, IconMove, IconPeople, IconSwitch, IconTag,
} from "@/components/icons";
import type { BoardLabel } from "@/lib/labels";
import { CopyPicker, CoverPicker, DuePicker, LabelPicker, MemberPicker, MovePicker } from "./card-pickers";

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

type Sub = null | "labels" | "members" | "cover" | "dates" | "move" | "copy";

export function QuickEdit({ card, rect, boardId, boardCode, labels, people, canEdit, onClose }: {
  card: QuickCard;
  rect: DOMRect;
  boardId: string;
  boardCode: string;
  labels: BoardLabel[];
  people: { id: string; name: string }[];
  canEdit: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(card.title);
  const [sub, setSub] = useState<Sub>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const area = useRef<HTMLTextAreaElement>(null);
  const [side, setSide] = useState<"right" | "left">("right");

  useLayoutEffect(() => {
    setSide(rect.right + 260 > window.innerWidth ? "left" : "right");
  }, [rect]);
  useEffect(() => {
    area.current?.focus();
    area.current?.select();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(".rt-options")) return;
      e.preventDefault();
      if (sub) setSub(null);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sub, onClose]);

  const ok = (text: string) => setMsg({ ok: true, text });
  const bad = (text: string) => setMsg({ ok: false, text });

  function save() {
    const t = title.replace(/\s+/g, " ").trim();
    if (!t || t === card.title) return onClose();
    start(async () => {
      const r = await renameCard(card.id, t);
      if (!r.ok) return bad(r.error);
      router.refresh();
      onClose();
    });
  }

  const link = typeof window !== "undefined" ? `${window.location.origin}/b/${boardCode}?card=${card.number}` : "";
  const top = Math.min(rect.top, window.innerHeight - 420);
  const actions: { key: Sub | "open" | "link" | "archive"; label: string; icon: React.ReactNode; edit?: boolean }[] = [
    { key: "open", label: "Open card", icon: <IconSwitch size={16} /> },
    { key: "labels", label: "Edit labels", icon: <IconTag size={16} />, edit: true },
    { key: "members", label: "Change members", icon: <IconPeople size={16} />, edit: true },
    { key: "cover", label: "Change cover", icon: <IconImage size={16} />, edit: true },
    { key: "dates", label: "Edit dates", icon: <IconCalendar size={16} />, edit: true },
    { key: "move", label: "Move", icon: <IconMove size={16} />, edit: true },
    { key: "copy", label: "Copy card", icon: <IconSwitch size={16} />, edit: true },
    { key: "link", label: "Copy link", icon: <IconLink size={16} /> },
    { key: "archive", label: "Archive", icon: <IconArchive size={16} />, edit: true },
  ];

  return createPortal(
    <div className="qe-wrap" role="dialog" aria-modal="true" aria-label={`Quick edit ${card.code}`}>
      <button type="button" className="qe-scrim" aria-label="Close quick edit" tabIndex={-1} onClick={onClose} />
      <div className="qe-card" style={{ left: rect.left, top, width: rect.width }}>
        <textarea
          ref={area}
          className="qe-title"
          value={title}
          maxLength={100}
          readOnly={!canEdit}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); save(); } }}
          aria-label="Card title"
        />
        <span className="qe-code">{card.code}</span>
        {canEdit && <button type="button" className="btn btn-primary btn-sm qe-save" disabled={pending} onClick={save}>Save</button>}
        {msg && <p className={`qe-msg ${msg.ok ? "is-ok" : "is-bad"}`} role="status">{msg.text}</p>}
      </div>

      <div className={`qe-actions qe-${side}`} style={side === "right" ? { left: rect.right + 8, top } : { left: rect.left - 8, top }}>
        {actions.filter((a) => !a.edit || canEdit).map((a) => (
          a.key === "open" ? (
            <Link key="open" href={`/b/${boardCode}?card=${card.number}`} scroll={false} className="qe-btn" onClick={onClose}>{a.icon} {a.label}</Link>
          ) : (
            <button key={a.key} type="button" className={`qe-btn${sub === a.key ? " is-on" : ""}`} disabled={pending}
              onClick={async () => {
                if (a.key === "link") {
                  try { await navigator.clipboard.writeText(link); ok("Card link copied."); } catch { bad("Could not copy the link."); }
                } else if (a.key === "archive") {
                  start(async () => {
                    const r = await setCardArchived(card.id, true);
                    if (!r.ok) return bad(r.error);
                    router.refresh();
                    onClose();
                  });
                } else setSub(sub === a.key ? null : (a.key as Sub));
              }}>
              {a.icon} {a.label}
            </button>
          )
        ))}
        {sub && (
          <div className="qe-sub">
            {sub === "labels" && <LabelPicker cardId={card.id} boardId={boardId} labels={labels} selected={card.labelIds} onDone={ok} onFail={bad} />}
            {sub === "members" && <MemberPicker cardId={card.id} people={people} selected={card.memberIds} onDone={ok} onFail={bad} />}
            {sub === "cover" && <CoverPicker cardId={card.id} current={card.cover} onDone={ok} onFail={bad} />}
            {sub === "dates" && <DuePicker cardId={card.id} due={card.due} onDone={(t) => { ok(t); setSub(null); }} onFail={bad} />}
            {sub === "move" && <MovePicker cardId={card.id} boardId={boardId} onDone={(t) => { ok(t); onClose(); }} onFail={bad} />}
            {sub === "copy" && <CopyPicker cardId={card.id} boardId={boardId} title={card.title} onDone={(t) => { ok(t); setSub(null); }} onFail={bad} />}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
