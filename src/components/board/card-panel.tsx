"use client";

// The opened card (phase 4): every section of a video with live checks.
// Each section saves on its own; the server checks again and so does the
// database. File slots (thumbnails, voice-over, copyright screenshot) upload
// to the private R2 bucket (phase 5, card-files.tsx).
import Link from "next/link";
import { VoiceButton } from "./card-voice";
import { CountUp } from "@/components/ui/count-up";
import { Select } from "@/components/ui/select";
import { setCardComplete } from "@/app/(app)/b/phase46-actions";
import { AddChecklistPopover, AttachPopover, Attachments, CardMenu, Checklists, downloadCardZip, ProviderLogo, type CardLink, type Checklist, type Notify, type ScriptVersion } from "./card-sections";
import { IconBullets, IconCheckBox, IconFields, IconChevron, IconClock, IconHash, IconNumbers, IconPaperclip, IconPlus } from "@/components/icons";
import { CompleteTick } from "./board";
import { CardButtons, type AutoButton } from "./automation-buttons";
import { MultiFileSlot } from "./card-files";
import { AbSummary, AbTestDialog, type AiSuggestion } from "./ab-test";
import type { StoredFile } from "@/lib/file-rules";
import { Popover } from "@/components/ui/popover";
import { LinkedText } from "./linked-text";
import { CommentsPanel, type FeedItem } from "./comments-panel";
import { CustomFieldsSection } from "./custom-fields";
import { ReferenceVideos, type ReferenceVideo } from "./reference-videos";
import { rememberCard } from "@/lib/recent-cards";
import { ExpiryCountdown } from "./expiry";
import { keepCard } from "@/app/(app)/b/menu-actions";
import type { CustomField, FieldValue } from "@/lib/custom-fields";
import { Avatar } from "@/components/brand";
import { IconBolt, IconCalendar, IconComment, IconPeople, IconRepeat, IconSpark, IconTag } from "@/components/icons";
import { RepeatPicker } from "./card-repeat";
import { compactCount } from "@/lib/powerups";

/** A small "i" in a circle for the Details tab. */
function IconInfoDot({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" aria-hidden="true">
      <circle cx="10" cy="10" r="7.25" /><path d="M10 9v4.5M10 6.5v.01" />
    </svg>
  );
}
import { runAiRewrite } from "@/app/(app)/b/ai-actions";
import { dueState, type Repeat } from "@/lib/due";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { colorName, type BoardLabel } from "@/lib/labels";
import { LabelChip } from "./card-labels";
import { LabelsPanel } from "./labels-panel";
import { CopyPicker, CoverPicker, DuePicker, MemberPicker, MovePicker } from "./card-pickers";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { growFromCard, justGrew } from "@/lib/card-motion";
import {
  addRenderLink, moveCard, removeRenderLink, saveDescription, savePublished, setCardArchived,
} from "@/app/(app)/b/actions";
import {
  IconAlert, IconAudio, IconCheck, IconClose, IconFilm, IconImage, IconLink, IconMove, IconShield, IconText, IconTitle,
} from "@/components/icons";
import {
  byteLength, checkFrameio, checkYouTube, DESCRIPTION_MAX, readyMissing,
} from "@/lib/card-rules";

export type PanelCard = {
  id: string;
  code: string;
  titleA: string;
  titleB: string;
  titleC: string;
  chosen: "a" | "b" | "c" | null;
  description: string;
  script: string;
  renderUrl: string;
  renderLinks: string[];
  publishedUrl: string;
  files: { thumbChosen: boolean; audio: boolean; copyright: boolean };
  listId: string;
  listName: string;
  listKind: "normal" | "ready" | "done";
  archived: boolean;
  createdBy: string;
  createdAt: string;
  // phase 4.5C
  number: number;
  labelIds: string[];
  memberIds: string[];
  due: string | null;
  start: string | null;     // 2026-12-17: start date, repeat and reminder (Dates popup)
  repeat: Repeat;
  reminder: number | null;
  cover: "a" | "b" | "c" | null;
  // phase 4.6
  complete: boolean;
  template: boolean;
  links: CardLink[];
  scripts: ScriptVersion[];
  checklists: Checklist[];
  // phase 4.7
  fieldValues: FieldValue[];
  feed: FeedItem[];
  references: ReferenceVideo[];
  coverImg: string | null; // the chosen thumbnail if uploaded, else a YouTube preview
  coverIsUpload: boolean;  // true when coverImg is the uploaded thumbnail
  ai: { ready: boolean; allowed: boolean; latest: AiSuggestion | null };  // Phase 8; allowed = switched on for this person by an admin
  uploads: { thumbs: Partial<Record<"a" | "b" | "c", StoredFile>>; audio: StoredFile[]; copyright: StoredFile[]; files: StoredFile[] };
  expiry: { at: string; reason: string; keeps: number } | null; // the 15-day rule
  // Power-Ups (2026-12-23)
  repeaterOn: boolean;           // Card repeater is switched on for the board
  voiceOn: boolean;              // Voice-over (ElevenLabs) is switched on for the board
  repeatText: string | null;     // "Every Mon at 9 am" when this card repeats
  yt: { views: number | null; likes: number | null; comments: number | null; fetchedAt: string } | null; // YouTube stats
};
export type PanelList = { id: string; name: string; kind: "normal" | "ready" | "done"; lastPosition: number };
type Res = { ok: boolean; error?: string; note?: string };

export function CardPanel({
  card, lists, closeHref, canEdit, canManage, boardId, labels, people, boardCode, meId, fields, buttons = [],
}: {
  buttons?: AutoButton[];
  fields: CustomField[];
  boardCode: string;
  meId: string;
  boardId: string;
  labels: BoardLabel[];
  people: { id: string; name: string }[];
  card: PanelCard;
  lists: PanelList[];
  closeHref: string;
  canEdit: boolean;
  canManage: boolean;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ kind: "ok" | "bad"; text: string; undo?: () => void } | null>(null);
  const notify: Notify = (kind, text, undo) => setMsg({ kind, text, undo });
  const [tool, setTool] = useState<{ key: "checklist" | "attach"; el: HTMLElement } | null>(null);
  const openTool = (key: "checklist" | "attach", el: HTMLElement) => setTool((cur) => (cur?.key === key ? null : { key, el }));
  const [abOpen, setAbOpen] = useState(false);
  // Right-hand pane, picked in the dock at the bottom of the card (Trello-style).
  // Clicking the open tab again hides the pane so the card gets the full width.
  const [pane, setPane] = useState<"comments" | "automations" | "details" | null>("comments");
  // Trello-style: once the title scrolls out of view, a slim bar with the tick,
  // the title and "+ Add" slides down at the top of the card column.
  // Remember this card in this browser for "Recently viewed" in the Attach popup.
  useEffect(() => {
    rememberCard({
      id: card.id, href: `/b/${boardCode}?card=${card.number}`, code: card.code,
      title: (card.chosen === "b" ? card.titleB : card.chosen === "c" ? card.titleC : card.titleA) || card.titleA || "Untitled",
      where: card.listName,
    });
  }, [card.id, card.number, card.code, card.titleA, card.titleB, card.titleC, card.chosen, card.listName, boardCode]);
  const titleRow = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  const [addMenu, setAddMenu] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const el = titleRow.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top < window.innerHeight / 2), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const [complete, setComplete] = useState(card.complete);
  // Speed pass: closing hides the card at once; the board URL loads behind it.
  const [closing, setClosing] = useState(false);
  // 04 Expanding cards: the window grows out of the clicked card (or, when the
  // loading outline already grew, appears in place without a second animation).
  const modalBox = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = modalBox.current;
    if (el && !growFromCard(el, card.number) && justGrew()) el.style.animation = "none";
  }, [card.number]);
  const close = () => { setClosing(true); router.push(closeHref, { scroll: false }); };
  useEffect(() => setComplete(card.complete), [card.complete]);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), msg.undo ? 8000 : 5000);
    return () => clearTimeout(t);
  }, [msg]);
  const [pending, start] = useTransition();
  type PickKey = "labels" | "members" | "dates" | "cover" | "move" | "copy" | "repeat";
  const [pickState, setPickState] = useState<{ key: PickKey; el: HTMLElement } | null>(null);
  const pick = pickState?.key ?? null;
  // Toggle a picker anchored to the clicked button (like Trello's popovers).
  const openPick = (key: PickKey, el: HTMLElement | null) =>
    setPickState((cur) => (cur?.key === key || !el ? null : { key, el }));
  const setPick = (key: null) => { if (key === null) setPickState(null); };
  const PICK_TITLE: Record<PickKey, string> = { labels: "Labels", members: "Members", dates: "Dates", cover: "Cover", move: "Move card", copy: "Copy card", repeat: "Repeat card" };
  const pickDone = (text: string) => { setMsg({ kind: "ok", text }); };
  const pickFail = (text: string) => { setMsg({ kind: "bad", text }); };
  const cardLabels = card.labelIds.map((id) => labels.find((l) => l.id === id)).filter((l): l is BoardLabel => Boolean(l));
  const cardPeople = card.memberIds.map((id) => people.find((p) => p.id === id)).filter((p): p is { id: string; name: string } => Boolean(p));
  const editable = canEdit && !card.archived;
  const current = lists.find((l) => l.id === card.listId);

  // Esc closes the reading view first, then the card (like Trello).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector(".reader")) return; // the script reader closes first
      if (document.querySelector(".abd-wrap:not([hidden])")) return; // the A/B test popup closes first
      const t = e.target as HTMLElement | null;
      if (t && ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      setClosing(true);
      router.push(closeHref, { scroll: false });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, closeHref]);

  function act(fn: () => Promise<Res>, okText: string, after?: () => void, undoOnFail?: () => void) {
    setMsg(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) { setMsg({ kind: "bad", text: r.error ?? "Something went wrong." }); undoOnFail?.(); }
      else {
        setMsg({ kind: "ok", text: r.note ?? okText });
        after?.(); // the action refreshed the page already
      }
    });
  }

  const missing = readyMissing({
    titleChosen: Boolean(card.chosen),
    thumbnailChosen: card.files.thumbChosen,
    description: Boolean(card.description.trim()),
    render: Boolean(card.renderUrl),
    copyright: card.files.copyright,
  });
  const canMoveTo = (l: PanelList) => l.id !== card.listId && (canManage || (l.kind !== "done" && current?.kind !== "done"));
  const chosenTitle = card.chosen === "b" ? card.titleB : card.chosen === "c" ? card.titleC : card.titleA;

  function toggleComplete() {
    const next = !complete;
    setComplete(next);
    act(() => setCardComplete(card.id, next), next ? "Marked complete." : "Marked not complete.", undefined, () => setComplete(!next));
  }

  if (closing) return null;
  return (
    <div className="modal-wrap">
      <Link href={closeHref} className="modal-scrim" aria-label="Close card" scroll={false} onClick={() => setClosing(true)} />
      <article ref={modalBox} className="modal modal-card" role="dialog" aria-modal="true" aria-labelledby="card-title">
        <div className="modal-top">
          {editable ? (
            <Select
              ariaLabel="List"
              size="sm"
              className="modal-list"
              value={card.listId}
              disabled={pending}
              options={lists.map((l) => ({
                value: l.id,
                label: l.name,
                hint: !canManage && l.kind === "done" && l.id !== card.listId ? "Managers only" : l.kind === "ready" && l.id !== card.listId ? "Complete cards only" : undefined,
                disabled: l.id !== card.listId && !canMoveTo(l),
              }))}
              onChange={(v) => {
                const to = lists.find((l) => l.id === v);
                if (to && to.id !== card.listId) act(() => moveCard(card.id, to.id, to.lastPosition + 1024), `Moved to ${to.name}.`);
              }}
            />
          ) : (
            <span className="modal-list-static">{card.listName}</span>
          )}
          <span className="card-code modal-top-code">{card.code}{card.template ? " · Template" : ""}</span>
          <span className="modal-top-end">
            {editable && (
              <button type="button" className="icon-btn modal-tool" aria-label="Change cover" title="Cover" onClick={(e) => openPick("cover", e.currentTarget)}><IconImage size={18} /></button>
            )}
            <CardMenu
              cardId={card.id}
              code={boardCode}
              number={card.number}
              joined={card.memberIds.includes(meId)}
              template={card.template}
              canEdit={editable}
              onOpenMove={(el) => openPick("move", el)}
              onOpenCopy={(el) => openPick("copy", el)}
              notify={notify}
              onArchived={close}
              canManage={canManage}
              onDeleted={close}
            />
            <Link href={closeHref} className="icon-btn modal-tool" aria-label="Close card" scroll={false} onClick={() => setClosing(true)}><IconClose size={18} /></Link>
          </span>
        </div>
        {card.cover && card.coverImg ? (
          <div className="modal-cover-img">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={card.coverImg} alt="" referrerPolicy="no-referrer" />
            {!card.coverIsUpload && <span className="modal-cover-note">Preview from the card&apos;s YouTube video until thumbnail {card.cover.toUpperCase()} is uploaded</span>}
          </div>
        ) : card.cover && (
          <div className="modal-cover-band"><span>Cover: thumbnail {card.cover.toUpperCase()}</span><small>Upload thumbnail {card.cover.toUpperCase()} below and it shows here.</small></div>
        )}

        {/* Trello-style: the card on the left and Comments and activity on the right, each scrolling on its own. */}
        <div className={`modal-body${pane ? "" : " is-solo"}`}>
        <div className="modal-left">
        <div className="card-sticky-wrap">
          <div className={`card-sticky${stuck ? " is-on" : ""}`} aria-hidden={!stuck}>
            <CompleteTick on={complete} onToggle={editable && stuck ? toggleComplete : undefined} />
            <span className="card-sticky-title">{chosenTitle || card.titleA || "Untitled"}</span>
            {editable && (
              <button type="button" className="btn btn-light btn-sm card-sticky-add" tabIndex={stuck ? 0 : -1} aria-haspopup="menu"
                onClick={(e) => setAddMenu(addMenu ? null : e.currentTarget)}>
                <IconPlus size={15} /> Add
              </button>
            )}
          </div>
        </div>
        {addMenu && (
          <Popover anchor={addMenu} title="Add to card" width={300} align="start" onClose={() => setAddMenu(null)}>
            <div className="add-menu" role="menu">
              {([
                ["Labels", "Organise, sort and prioritise", <IconTag key="i" size={18} />, () => openPick("labels", addMenu)],
                ["Dates", "Due date and time", <IconCalendar key="i" size={18} />, () => openPick("dates", addMenu)],
                ["Checklist", "Add subtasks", <IconCheckBox key="i" size={18} />, () => openTool("checklist", addMenu)],
                ["Members", "Assign people", <IconPeople key="i" size={18} />, () => openPick("members", addMenu)],
                ["Attachment", "Links, files and scripts", <IconPaperclip key="i" size={18} />, () => openTool("attach", addMenu)],
                ["Reference video", "A YouTube link to follow", <IconFilm key="i" size={18} />, () => {
                  const input = document.getElementById(`ref-add-${card.id}`);
                  input?.scrollIntoView({ block: "center", behavior: "smooth" });
                  input?.focus({ preventScroll: true });
                }],
                ["Custom fields", "Priority, Editor, Level and more", <IconFields key="i" size={18} />, () => {
                  document.getElementById("cf-title")?.scrollIntoView({ block: "start", behavior: "smooth" });
                }],
                ...(card.repeaterOn ? [["Repeat", "Make a copy on a schedule", <IconRepeat key="i" size={18} />, () => openPick("repeat", addMenu)] as const] : []),
              ] as const).map(([label, hint, icon, go]) => (
                <button key={label} type="button" role="menuitem" onClick={() => { const anchor = addMenu; setAddMenu(null); if (anchor) go(); }}>
                  <span className="add-menu-icon">{icon}</span>
                  <span className="add-menu-text"><b>{label}</b><small>{hint}</small></span>
                </button>
              ))}
            </div>
          </Popover>
        )}
        <header className="modal-head">
          <div className="modal-title-row" ref={titleRow}>
            <CompleteTick large on={complete} onToggle={editable ? toggleComplete : undefined} />
            <h2 id="card-title">{chosenTitle || card.titleA || "Untitled"}</h2>
          </div>
          {card.archived && <p><span className="status status-bad archived-pill">Archived</span></p>}
          {editable && (
            <div className="card-toolbar" role="toolbar" aria-label="Add to this card">
              <button type="button" className={addMenu ? "is-on" : ""} aria-haspopup="menu" onClick={(e) => setAddMenu(addMenu ? null : e.currentTarget)}><IconPlus size={15} /> Add</button>
              <button type="button" className={pick === "labels" ? "is-on" : ""} onClick={(e) => openPick("labels", e.currentTarget)}><IconTag size={15} /> Labels</button>
              <button type="button" className={tool?.key === "checklist" ? "is-on" : ""} onClick={(e) => openTool("checklist", e.currentTarget)}><IconCheckBox size={15} /> Checklist</button>
              <button type="button" className={pick === "members" ? "is-on" : ""} onClick={(e) => openPick("members", e.currentTarget)}><IconPeople size={15} /> Members</button>
              <button type="button" className={tool?.key === "attach" ? "is-on" : ""} onClick={(e) => openTool("attach", e.currentTarget)}><IconPaperclip size={15} /> Attachment</button>
              <button type="button" className={abOpen ? "is-on" : ""} onClick={() => setAbOpen(true)}><IconTitle size={15} /> A/B test</button>
            </div>
          )}
          {tool?.key === "attach" && <AttachPopover cardId={card.id} anchor={tool.el} notify={notify} onClose={() => setTool(null)} />}
          {tool?.key === "checklist" && <AddChecklistPopover cardId={card.id} anchor={tool.el} notify={notify} onClose={() => setTool(null)} />}
          {pickState && (
            <Popover anchor={pickState.el} title={pickState.key === "labels" ? undefined : PICK_TITLE[pickState.key]} onClose={() => setPickState(null)}
              tall={pickState.key === "labels" || pickState.key === "dates"} width={pickState.key === "labels" ? 330 : pickState.key === "dates" || pickState.key === "repeat" ? 320 : 304}
              className={pickState.key === "labels" ? "lp-pop" : pickState.key === "dates" ? "dc-pop" : ""} align={pickState.key === "cover" || pickState.key === "move" || pickState.key === "copy" ? "end" : "start"}>
              {pick === "labels" && <LabelsPanel cardId={card.id} boardId={boardId} labels={labels} selected={card.labelIds} canEdit={editable} onClose={() => setPickState(null)} onDone={pickDone} onFail={pickFail} />}
              {pick === "members" && <MemberPicker cardId={card.id} people={people} selected={card.memberIds} onDone={pickDone} onFail={pickFail} />}
              {pick === "dates" && <DuePicker cardId={card.id} due={card.due} more={{ start: card.start, repeat: card.repeat, reminder: card.reminder }} onDone={(t) => { pickDone(t); setPick(null); }} onFail={pickFail} />}
              {pick === "cover" && <CoverPicker cardId={card.id} current={card.cover} onDone={pickDone} onFail={pickFail} />}
              {pick === "move" && <MovePicker cardId={card.id} boardId={boardId} onDone={(t) => { pickDone(t); setPick(null); }} onFail={pickFail} />}
              {pick === "repeat" && <RepeatPicker cardId={card.id} onDone={(t) => { pickDone(t); setPick(null); }} onFail={pickFail} />}
              {pick === "copy" && <CopyPicker cardId={card.id} boardId={boardId} title={card.titleA} onDone={(t) => { pickDone(t); setPick(null); }} onFail={pickFail} />}
            </Popover>
          )}
          {(cardLabels.length > 0 || cardPeople.length > 0 || card.due || editable) && (
            <div className="card-chips">
              {cardPeople.length > 0 && (
                <div className="chip-group"><span className="chip-label">Members</span>
                  <span className="modal-labels">
                    <span className="avatar-stack">{cardPeople.map((p) => <Avatar key={p.id} name={p.name} size={32} />)}</span>
                    {editable && <button type="button" className="icon-btn modal-label-add is-round" aria-label="Add or remove members" onClick={(e) => openPick("members", e.currentTarget)}><IconPlus size={16} /></button>}
                  </span>
                </div>
              )}
              {cardLabels.length > 0 && (
                <div className="chip-group"><span className="chip-label">Labels</span>
                  <span className="modal-labels">
                    {cardLabels.map((l) => (
                      editable
                        ? <button key={l.id} type="button" className="modal-label-btn" aria-label={`Label ${l.name || colorName(l.color)}. Change labels`} onClick={(e) => openPick("labels", e.currentTarget)}><LabelChip name={l.name} color={l.color} /></button>
                        : <LabelChip key={l.id} name={l.name} color={l.color} />
                    ))}
                    {editable && <button type="button" className="icon-btn modal-label-add" aria-label="Add a label" onClick={(e) => openPick("labels", e.currentTarget)}><IconPlus size={16} /></button>}
                  </span>
                </div>
              )}
              {card.due
                ? <DueChip due={card.due} complete={complete} inDone={card.listKind === "done"} editable={editable} onOpen={(el) => openPick("dates", el)} />
                : editable && (
                  <div className="chip-group"><span className="chip-label">Due date</span>
                    <button type="button" className="due-chip is-empty" onClick={(e) => openPick("dates", e.currentTarget)}>
                      <IconCalendar size={15} /> <span className="due-when">Add a due date</span>
                    </button>
                  </div>
                )}
              {card.repeatText && (
                <div className="chip-group"><span className="chip-label">Repeats</span>
                  <button type="button" className="due-chip rp-chip" disabled={!editable} onClick={(e) => openPick("repeat", e.currentTarget)}>
                    <IconRepeat size={15} /> <span className="due-when">{card.repeatText}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </header>

        <div className={`gate ${missing.length ? "gate-open" : "gate-ok"}`}>
          {missing.length ? <IconAlert size={16} /> : <IconCheck size={16} />}
          {missing.length
            ? <span><b>Not ready to publish yet.</b> Missing: {missing.join(", ")}.</span>
            : <span><b>Ready to publish.</b> Every required section is complete.</span>}
        </div>

        {card.expiry && (
          <ExpiryCountdown at={card.expiry.at} reason={card.expiry.reason} keeps={card.expiry.keeps} canKeep={canManage} busy={pending}
            onKeep={() => act(async () => { const r = await keepCard(card.id); return r.ok ? { ok: true } : r; }, "Kept for 15 more days.")}
            onDownload={() => void downloadCardZip(card.id, notify)} />
        )}

        {msg && (
          <p className={msg.kind === "bad" ? "field-error panel-msg" : "flash flash-ok panel-msg"} role={msg.kind === "bad" ? "alert" : "status"}>
            {msg.text}
            {msg.undo && <button type="button" className="btn btn-light btn-sm panel-undo" onClick={() => { const u = msg.undo; setMsg(null); u?.(); }}>Undo</button>}
          </p>
        )}

          <div className="modal-main">
            <Bay icon={<IconTitle size={18} />} title="Titles and thumbnails" note="A/B test pairs · the marked pair ships"
              action={<button type="button" className="btn btn-light btn-sm bay-edit" onClick={() => setAbOpen(true)}>Open A/B test</button>}>
              <AbSummary thumbs={card.uploads.thumbs} titles={{ a: card.titleA, b: card.titleB, c: card.titleC }}
                cover={card.cover} titleChosen={card.chosen} onOpen={() => setAbOpen(true)} />
            </Bay>

            <Description cardId={card.id} value={card.description} editable={editable} busy={pending}
              onSave={(v, done) => act(() => saveDescription(card.id, v), "Description saved.", done)}
              notify={notify}
              ai={{
                ready: card.ai.ready,
                allowed: card.ai.allowed,
                missing: [
                  !Object.keys(card.uploads.thumbs).length && "at least one thumbnail (A/B test)",
                  !(card.scripts[0]?.body ?? card.script).trim() && "the script .txt file in Attachments",
                ].filter(Boolean).join(" and "),
              }} />

            <ReferenceVideos cardId={card.id} items={card.references} editable={editable} notify={notify} />

            <CustomFieldsSection cardId={card.id} boardId={boardId} fields={fields} values={card.fieldValues} people={people}
              editable={editable} canManage={canManage} notify={(k, t) => notify(k, t)} />

            <Checklists checklists={card.checklists} people={people} editable={editable} notify={notify} />

            <Attachments cardId={card.id} code={card.code} links={card.links} scripts={card.scripts} editable={editable} notify={notify}
              coverImg={card.cover && !card.coverIsUpload ? card.coverImg : null} uploads={card.uploads.files} />

            <Bay icon={<IconAudio size={18} />} title="Voice-over" note="MP3, WAV, M4A, OGG · many files · up to 30 MB each"
              action={card.voiceOn && editable ? <VoiceButton cardId={card.id} boardId={boardId} script={card.script} allowed={card.ai.allowed} notify={notify} /> : undefined}>
              <MultiFileSlot cardId={card.id} slot="audio" files={card.uploads.audio} editable={editable} notify={notify}
                empty="Upload the voice-over" more="Add more voice-over files" />
            </Bay>

            <RenderLinks links={card.renderLinks} editable={editable} busy={pending}
              onAdd={(v, done) => act(() => addRenderLink(card.id, v), "Frame.io link checked and saved.", done)}
              onRemove={(v) => act(() => removeRenderLink(card.id, v), "Link removed.")} />

            <Bay icon={<IconShield size={18} />} title="Copyright check" note="Screenshots · any image · needed before Ready to publish">
              <MultiFileSlot cardId={card.id} slot="copyright" files={card.uploads.copyright} editable={editable} notify={notify}
                empty="Upload the copyright-check screenshots" more="Add more screenshots" />
            </Bay>

            <Published value={card.publishedUrl} editable={editable} busy={pending}
              onSave={(v, done) => act(() => savePublished(card.id, v), v ? "YouTube link saved." : "Link removed.", done)} />
            {card.yt && card.publishedUrl && <YoutubeStats yt={card.yt} />}

          </div>

          {canEdit && card.archived && (
            <div className="modal-facts">
            <button type="button" className="side-action" disabled={pending} onClick={() => act(() => setCardArchived(card.id, false), "Card restored.")}>
              <IconMove size={16} /> Restore to the board
            </button>
            </div>
          )}
        </div>

        {pane === "comments" && (
          <aside className="modal-right" aria-label="Comments and activity">
            <CommentsPanel cardId={card.id} cardNumber={card.number} boardCode={boardCode} feed={card.feed} meId={meId}
              canComment={canEdit} canModerate={canManage} />
          </aside>
        )}
        {pane === "automations" && (
          <aside className="modal-right pane-alt" aria-label="Automations">
            <h3 className="pane-title"><IconBolt size={18} /> Automations</h3>
            {buttons.length > 0 && canEdit
              ? <CardButtons buttons={buttons} cardId={card.id} canEdit={editable} />
              : <p className="pane-empty">{canEdit
                  ? "No card buttons on this board yet. A manager adds them in the board's Automations menu; each one runs its steps on this card in one click."
                  : "Card buttons are for people who can edit this board."}</p>}
          </aside>
        )}
        {pane === "details" && (
          <aside className="modal-right pane-alt" aria-label="Details">
            <h3 className="pane-title"><IconInfoDot size={18} /> Details</h3>
            <div>
              <p className="side-label">Sections</p>
              <ul className="side-checks">
                <li className={card.chosen ? "is-ok" : ""}>Titles</li>
                <li className={card.files.thumbChosen ? "is-ok" : ""}>Thumbnail</li>
                <li className={card.description.trim() ? "is-ok" : ""}>Description</li>
                <li className={card.script.trim() ? "is-ok" : ""}>Script</li>
                <li className={card.files.audio ? "is-ok" : ""}>Voice-over</li>
                <li className={card.renderUrl ? "is-ok" : ""}>Render</li>
                <li className={card.files.copyright ? "is-ok" : ""}>Copyright</li>
              </ul>
            </div>
            <div>
              <p className="side-label">Created</p>
              <p className="muted-sm">{card.createdBy} · {card.createdAt}</p>
            </div>

          </aside>
        )}
        </div>
        <AbTestDialog open={abOpen} onClose={() => setAbOpen(false)}
          cardId={card.id} editable={editable} thumbs={card.uploads.thumbs} cover={card.cover}
          titles={{ a: card.titleA, b: card.titleB, c: card.titleC }} titleChosen={card.chosen} description={card.description}
          ai={card.ai} notify={notify}
          scriptWords={(() => { const t = (card.scripts[0]?.body ?? card.script).trim(); return t ? t.split(/\s+/).length : 0; })()}
          scriptName={card.scripts[0]?.fileName ?? ""} />
      </article>
      <nav className="card-dock" aria-label="Card panels">
        {([
          ["comments", "Comments", <IconComment key="c" size={16} />],
          ["automations", "Automations", <IconBolt key="a" size={16} />],
          ["details", "Details", <IconInfoDot key="d" size={16} />],
        ] as const).map(([k, label, icon]) => (
          <button key={k} type="button" className={pane === k ? "is-on" : ""} aria-pressed={pane === k}
            title={pane === k ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            onClick={() => setPane(pane === k ? null : k)}>
            {icon}<span>{label}</span>
          </button>
        ))}
      </nav>

    </div>
  );
}

// ---------------------------------------------------------------- due date
// The due date under the title (like Trello): the date and time, a status tag
// (Complete in green once the card is ticked, Overdue in red, Due soon in
// amber) and a chevron; clicking it opens the Dates calendar.
const DUE_TAG = { done: "Complete", overdue: "Overdue", soon: "Due soon", later: "" } as const;

function DueChip({ due, complete, inDone, editable, onOpen }: {
  due: string; complete: boolean; inDone: boolean; editable: boolean; onOpen: (el: HTMLElement) => void;
}) {
  const state = complete ? "done" : dueState(due, inDone);
  const tag = DUE_TAG[state];
  const inner = (
    <>
      <span className="due-when">{fmtDateTime(due)}</span>
      {tag && <span className={`due-tag is-${state}`}>{tag}</span>}
      {editable && <IconChevron size={15} className="due-caret" />}
    </>
  );
  return (
    <div className="chip-group"><span className="chip-label">Due date</span>
      {editable
        ? <button type="button" className="due-chip" aria-label={`Due ${fmtDateTime(due)}${tag ? `, ${tag}` : ""}. Change the due date`} onClick={(e) => onOpen(e.currentTarget)}>{inner}</button>
        : <span className="due-chip is-static">{inner}</span>}
    </div>
  );
}

// ---------------------------------------------------------------- sections
function Bay({ icon, title, note, badge, action, children }: {
  icon: React.ReactNode; title: string; note?: React.ReactNode; badge?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <section className="bay">
      <header className="bay-head">
        <span className="bay-icon">{icon}</span>
        <h3>{title}</h3>
        {note && <span className="bay-note">{note}</span>}
        {(badge || action) && <span className="bay-tools">{badge}{action}</span>}
      </header>
      {children}
    </section>
  );
}

/** The small "Edit" button in a section header (like Trello's). */
function EditButton({ onClick, label }: { onClick: () => void; label: string }) {
  return <button type="button" className="btn btn-light btn-sm bay-edit" aria-label={label} onClick={onClick}>Edit</button>;
}

// ---------------------------------------------------------------- titles
// ---------------------------------------------------------------- description
// View mode shows links as chips; Edit (or a click on the text) opens the
// editor. What you type is kept as a draft in this browser until you save or
// discard it, so closing the card or the editor never loses it; meanwhile the
// header says "Unsaved changes", like Trello. The text goes to YouTube as is,
// so the toolbar only adds plain-text helpers (lists, chapters, links,
// hashtags), never bold or other markup.
const draftKey = (cardId: string) => `rt-desc-draft:${cardId}`;
const readDraft = (cardId: string) => { try { return localStorage.getItem(draftKey(cardId)); } catch { return null; } };
const writeDraft = (cardId: string, v: string | null) => {
  try { if (v === null) localStorage.removeItem(draftKey(cardId)); else localStorage.setItem(draftKey(cardId), v); } catch { /* private mode */ }
};

function Description({ cardId, value, editable, busy, onSave, notify, ai }: {
  cardId: string; value: string; editable: boolean; busy: boolean; onSave: (v: string, done: () => void) => void;
  notify: Notify; ai: { ready: boolean; allowed: boolean; missing: string };
}) {
  const router = useRouter();
  const [generating, startGen] = useTransition();
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(value);
  const [draft, setDraft] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const d = readDraft(cardId); setDraft(d !== null && d !== value ? d : null); }, [cardId, value]);
  useEffect(() => { if (!editing) setV(draft ?? value); }, [value, editing, draft]);
  const bytes = useMemo(() => byteLength(v), [v]);
  const over = v.length > DESCRIPTION_MAX || bytes > DESCRIPTION_MAX;
  const unsaved = editing ? v !== value : draft !== null;

  const change = (next: string) => {
    setV(next);
    const d = next === value ? null : next;
    writeDraft(cardId, d);
    setDraft(d);
  };
  const open = () => { setV(draft ?? value); setEditing(true); };
  const discard = () => { writeDraft(cardId, null); setDraft(null); setV(value); setEditing(false); setHelp(false); };
  const save = () => onSave(v, () => { writeDraft(cardId, null); setDraft(null); setEditing(false); setHelp(false); });
  // AI: reads the thumbnails and the script .txt, writes a description with hashtags into the editor (saved only with Save).
  const generate = () => startGen(async () => {
    const r = await runAiRewrite(cardId);
    if (!r.ok) { notify("bad", r.error); return; }
    if (!r.description.trim()) { notify("bad", "The AI did not return a description. Please try again."); return; }
    change(r.description);
    setEditing(true);
    notify("ok", "Description written from the thumbnails and the script. Check it, then press Save.");
    router.refresh();
  });
  const aiButton = editable ? (
    <button type="button" className="btn-ai btn-ai-sm" data-no-loader disabled={!ai.allowed || !ai.ready || Boolean(ai.missing) || generating || busy} onClick={generate}
      title={!ai.allowed ? "AI is not switched on for you. Ask an admin to turn it on in Admin > People." : !ai.ready ? "Add OPENAI_API_KEY to the server settings first" : ai.missing ? `Add ${ai.missing} first` : "Write the description with AI from the thumbnails and the script"}>
      <IconSpark size={14} className="btn-ai-spark" /> {generating ? "Generating…" : "Generate"}
    </button>
  ) : null;

  // Toolbar: works on the selected lines (or the line with the cursor).
  const edit = (fn: (text: string, start: number, end: number) => { text: string; start: number; end: number }) => {
    const el = box.current;
    if (!el) return;
    const r = fn(v, el.selectionStart, el.selectionEnd);
    change(r.text);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(r.start, r.end); });
  };
  const prefixLines = (make: (i: number) => string) => edit((text, s, e) => {
    const a = text.lastIndexOf("\n", s - 1) + 1;
    const bIdx = text.indexOf("\n", e);
    const b = bIdx === -1 ? text.length : bIdx;
    const lines = text.slice(a, b).split("\n").map((l, i) => make(i) + l.replace(/^(• |\d+\. )/, ""));
    const block = lines.join("\n");
    return { text: text.slice(0, a) + block + text.slice(b), start: a, end: a + block.length };
  });
  const insert = (snippet: string, selectFrom = 0, selectLen = 0) => edit((text, s, e) => {
    const t = text.slice(0, s) + snippet + text.slice(e);
    return { text: t, start: s + selectFrom, end: s + selectFrom + selectLen };
  });
  const atLineStart = (snippet: string) => edit((text, s) => {
    const a = text.lastIndexOf("\n", s - 1) + 1;
    return { text: text.slice(0, a) + snippet + text.slice(a), start: s + snippet.length, end: s + snippet.length };
  });

  const showEditor = editable && (editing || (!value.trim() && draft === null));
  return (
    <Bay icon={<IconText size={18} />} title="Description"
      note={editing || showEditor ? <span className={over ? "is-bad" : ""}>{v.length.toLocaleString("en-IN")} characters · {bytes.toLocaleString("en-IN")} / 5,000 bytes</span> : undefined}
      badge={unsaved ? <span className="unsaved-tag">Unsaved changes</span> : undefined}
      action={editable ? <>{aiButton}{!editing && !showEditor && <EditButton label="Edit description" onClick={open} />}</> : undefined}>
      {showEditor ? (
        <div className={`desc-editor${editing ? " is-open" : ""}`}>
          {editing && (
            <div className="desc-tools" role="toolbar" aria-label="Description tools">
              <button type="button" title="Bulleted list" aria-label="Bulleted list" onClick={() => prefixLines(() => "• ")}><IconBullets size={17} /></button>
              <button type="button" title="Numbered list" aria-label="Numbered list" onClick={() => prefixLines((i) => `${i + 1}. `)}><IconNumbers size={17} /></button>
              <span className="desc-tools-sep" />
              <button type="button" title="Chapter time (YouTube chapters)" aria-label="Add a chapter time" onClick={() => atLineStart("00:00 ")}><IconClock size={17} /></button>
              <button type="button" title="Link" aria-label="Add a link" onClick={() => insert("https://", 8, 0)}><IconLink size={17} /></button>
              <button type="button" title="Hashtag" aria-label="Add a hashtag" onClick={() => insert("#", 1, 0)}><IconHash size={17} /></button>
              <button type="button" className={`desc-help-btn${help ? " is-on" : ""}`} aria-pressed={help} onClick={() => setHelp(!help)}>Formatting help</button>
            </div>
          )}
          <textarea ref={box} className="area" rows={editing ? 10 : 4} value={v} autoFocus={editing} placeholder="Add the YouTube description…" aria-label="Description"
            onChange={(e) => change(e.target.value)}
            onFocus={() => setEditing(true)}
            onKeyDown={(e) => {
              if (e.key === "Escape") { e.stopPropagation(); setEditing(false); setHelp(false); } // keeps the draft
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !over && v !== value) { e.preventDefault(); save(); }
            }} />
          {help && (
            <div className="desc-help">
              <p>The description is plain text: YouTube shows it exactly as written here.</p>
              <ul>
                <li>Links (https://…) become clickable on YouTube.</li>
                <li>Chapters: lines starting with a time, the first one 00:00, for example <code>00:00 Intro</code>, <code>01:25 Clip 1</code>.</li>
                <li>Hashtags: words starting with #, for example <code>#football</code>.</li>
                <li>Lists: lines starting with • or 1. 2. 3.</li>
                <li>Ctrl + Enter saves. Esc closes the editor and keeps your draft.</li>
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div
          className={`textbox desc-view${editable ? " is-editable" : ""}`}
          role={editable ? "button" : undefined}
          tabIndex={editable ? 0 : undefined}
          title={editable ? "Click to edit" : undefined}
          onPointerDown={(e) => {
            // Grabbing the resize corner: lift the 260 px cap so the box can be dragged taller.
            const el = e.currentTarget;
            const r = el.getBoundingClientRect();
            if (e.clientX - r.left > r.width - 18 && e.clientY - r.top > r.height - 18) {
              el.style.height = `${el.offsetHeight}px`;
              el.style.maxHeight = "none";
            }
          }}
          onClick={(e) => {
            // Dragging the resize corner or the scrollbar is not a click on the text.
            const el = e.currentTarget;
            const r = el.getBoundingClientRect();
            const x = e.clientX - r.left;
            const y = e.clientY - r.top;
            if (x > el.clientWidth || y > el.clientHeight || (x > r.width - 18 && y > r.height - 18)) return;
            if (window.getSelection()?.toString()) return; // selecting text to copy
            if (editable) open();
          }}
          onKeyDown={(e) => { if (editable && e.key === "Enter" && e.target === e.currentTarget) { e.preventDefault(); open(); } }}
        >
          {value ? <LinkedText text={value} /> : <em className="muted-sm">{draft !== null ? "No saved description yet. Open Edit to finish your draft." : "No description yet."}</em>}
        </div>
      )}
      {over && <p className="field-msg">YouTube allows 5,000 characters and 5,000 bytes. Emoji and some letters use 2 to 4 bytes each.</p>}
      {editing && (
        <div className="bay-actions">
          <button type="button" className="btn btn-primary btn-sm" disabled={over || busy || v === value} onClick={save}>Save</button>
          <button type="button" className="btn-text btn-text-plain" onClick={discard}>Discard changes</button>
        </div>
      )}
    </Bay>
  );
}

// ---------------------------------------------------------------- links (render, published)
function LinkSection({ icon, title, note, value, editable, busy, placeholder, ariaLabel, check, saveText, emptyText, onSave }: {
  icon: React.ReactNode; title: string; note: string; value: string; editable: boolean; busy: boolean;
  placeholder: string; ariaLabel: string; check: (v: string) => { ok: boolean; error?: string }; saveText: string; emptyText: string;
  onSave: (v: string, done: () => void) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(value);
  useEffect(() => { if (!editing) setV(value); }, [value, editing]);
  const result = v.trim() ? check(v) : null;
  const changed = v.trim() !== value;
  const showInput = editable && (editing || !value);
  return (
    <Bay icon={icon} title={title} note={note}
      action={editable && value && !editing ? <EditButton label={`Edit ${title}`} onClick={() => setEditing(true)} /> : undefined}>
      {value && !editing && (
        <div className="link-field is-ok">
          <ProviderLogo url={value} size={20} />
          <span className="link-text">{value}</span>
          <a className="btn-link" href={value} target="_blank" rel="noopener noreferrer">Open</a>
        </div>
      )}
      {showInput && (
        <>
          <div className={`link-input${result && !result.ok ? " is-bad" : ""}`}>
            <ProviderLogo url={placeholder} size={18} />
            <input value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} aria-label={ariaLabel} inputMode="url" spellCheck={false}
              autoFocus={editing}
              onKeyDown={(e) => {
                if (e.key === "Escape" && editing) { e.stopPropagation(); setV(value); setEditing(false); }
                if (e.key === "Enter" && changed && !(result && !result.ok)) { e.preventDefault(); onSave(v.trim(), () => setEditing(false)); }
              }} />
          </div>
          {result && !result.ok && <p className="field-msg">{result.error}</p>}
          {(changed || editing) && (
            <div className="bay-actions">
              <button type="button" className="btn btn-dark btn-sm" disabled={busy || !changed || Boolean(result && !result.ok)} onClick={() => onSave(v.trim(), () => setEditing(false))}>
                {v.trim() ? saveText : "Remove link"}
              </button>
              <button type="button" className="btn-text btn-text-plain" onClick={() => { setV(value); setEditing(false); }}>Cancel</button>
            </div>
          )}
        </>
      )}
      {!editable && !value && <p className="muted-sm">{emptyText}</p>}
    </Bay>
  );
}

/** Final render: any number of Frame.io share links (first one is the main link). */
function RenderLinks({ links, editable, busy, onAdd, onRemove }: {
  links: string[]; editable: boolean; busy: boolean;
  onAdd: (v: string, done: () => void) => void; onRemove: (v: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [v, setV] = useState("");
  const result = v.trim() ? checkFrameio(v) : null;
  const ok = Boolean(result?.ok);
  const showInput = editable && (adding || links.length === 0);
  const save = () => { if (ok && !busy) onAdd(v.trim(), () => { setV(""); setAdding(false); }); };
  const cancel = () => { setV(""); setAdding(false); };
  return (
    <Bay icon={<ProviderLogo url="https://f.io/" size={20} />} title="Final render (Frame.io)"
      note={links.length > 1 ? `${links.length} links` : "Paste the Frame.io share link"}>
      {links.length > 0 && (
        <ul className="rl-list">
          {links.map((u, i) => (
            <li key={u} className="link-field is-ok">
              <ProviderLogo url={u} size={20} />
              <span className="link-text">{u}</span>
              {i === 0 && links.length > 1 && <span className="rl-main">Main</span>}
              <a className="btn-link" href={u} target="_blank" rel="noopener noreferrer">Open</a>
              {editable && (
                <button type="button" className="icon-btn rl-x" aria-label={`Remove ${u}`} disabled={busy} onClick={() => onRemove(u)}>
                  <IconClose size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {showInput && (
        <>
          <div className={`link-input${result && !result.ok ? " is-bad" : ""}`}>
            <ProviderLogo url="https://f.io/" size={18} />
            <input value={v} onChange={(e) => setV(e.target.value)} placeholder="https://f.io/…" aria-label="Frame.io share link" inputMode="url" spellCheck={false}
              autoFocus={adding}
              onKeyDown={(e) => {
                if (e.key === "Escape" && adding) { e.stopPropagation(); cancel(); }
                if (e.key === "Enter") { e.preventDefault(); save(); }
              }} />
          </div>
          {result && !result.ok && <p className="field-msg">{result.error}</p>}
          {(v.trim() || adding) && (
            <div className="bay-actions">
              <button type="button" className="btn-text btn-text-plain" onClick={cancel}>Cancel</button>
              <button type="button" className="btn btn-primary btn-sm" disabled={busy || !ok} onClick={save}>Check and save</button>
            </div>
          )}
        </>
      )}
      {editable && links.length > 0 && !adding && (
        <button type="button" className="btn btn-light btn-sm rl-add" onClick={() => setAdding(true)}><IconPlus size={14} /> Add another link</button>
      )}
      {!editable && links.length === 0 && <p className="muted-sm">No render link yet.</p>}
    </Bay>
  );
}

function Published({ value, editable, busy, onSave }: { value: string; editable: boolean; busy: boolean; onSave: (v: string, done: () => void) => void }) {
  return (
    <LinkSection icon={<ProviderLogo url="https://youtu.be/" size={20} />} title="Published on YouTube" note="Add it once the video is live" value={value} editable={editable} busy={busy}
      placeholder="https://youtu.be/…" ariaLabel="YouTube link" check={checkYouTube} saveText="Save link" emptyText="Not published yet." onSave={onSave} />
  );
}

/** YouTube stats Power-Up: the published video's numbers. */
function YoutubeStats({ yt }: { yt: NonNullable<PanelCard["yt"]> }) {
  const exact = (n: number | null) => (n == null ? "Hidden" : n.toLocaleString("en-IN"));
  return (
    <div className="yt-stats" aria-label="YouTube stats">
      {([["Views", yt.views], ["Likes", yt.likes], ["Comments", yt.comments]] as const).map(([k, v]) => (
        <div key={k} className="yt-stat" title={`${k}: ${exact(v)}`}><small>{k}</small><b>{v == null ? "–" : <CountUp value={v} format={compactCount} />}</b></div>
      ))}
      <p className="yt-when">From YouTube, <time dateTime={yt.fetchedAt} title={fmtDateTime(yt.fetchedAt)}>{fmtAgo(yt.fetchedAt)}</time></p>
    </div>
  );
}
