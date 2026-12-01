"use client";

// The opened card (phase 4): every section of a video with live checks.
// Each section saves on its own; the server checks again and so does the
// database. File slots (thumbnails, voice-over, copyright screenshot) get
// their uploads in phase 5.
import Link from "next/link";
import { Select } from "@/components/ui/select";
import { setCardComplete } from "@/app/(app)/b/phase46-actions";
import { AddChecklistPopover, AttachPopover, Attachments, CardMenu, Checklists, type CardLink, type Checklist, type Notify, type ScriptVersion } from "./card-sections";
import { IconCheckBox, IconChevron, IconPaperclip, IconPlus } from "@/components/icons";
import { CompleteTick } from "./board";
import { Popover } from "@/components/ui/popover";
import { LinkedText } from "./linked-text";
import { CommentsPanel, type FeedItem } from "./comments-panel";
import { CustomFieldsSection } from "./custom-fields";
import type { CustomField, FieldValue } from "@/lib/custom-fields";
import { Avatar } from "@/components/brand";
import { IconCalendar, IconPeople, IconTag } from "@/components/icons";
import { dueState } from "@/lib/due";
import { fmtDateTime } from "@/lib/format";
import { colorName, type BoardLabel } from "@/lib/labels";
import { LabelChip } from "./card-labels";
import { LabelsPanel } from "./labels-panel";
import { CopyPicker, CoverPicker, DuePicker, MemberPicker, MovePicker } from "./card-pickers";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  moveCard, saveDescription, savePublished, saveRender, saveTitles, setCardArchived,
} from "@/app/(app)/b/actions";
import {
  IconAlert, IconCheck, IconClose, IconFilm, IconImage, IconLink, IconMove, IconShield, IconText, IconTitle,
} from "@/components/icons";
import {
  byteLength, checkFrameio, checkYouTube, DESCRIPTION_MAX, readyMissing, TITLE_MAX, titleProblem,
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
};
export type PanelList = { id: string; name: string; kind: "normal" | "ready" | "done"; lastPosition: number };
type Res = { ok: boolean; error?: string; note?: string };

export function CardPanel({
  card, lists, closeHref, canEdit, canManage, boardId, labels, people, boardCode, meId, fields,
}: {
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
  const [complete, setComplete] = useState(card.complete);
  // Speed pass: closing hides the card at once; the board URL loads behind it.
  const [closing, setClosing] = useState(false);
  const close = () => { setClosing(true); router.push(closeHref, { scroll: false }); };
  useEffect(() => setComplete(card.complete), [card.complete]);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), msg.undo ? 8000 : 5000);
    return () => clearTimeout(t);
  }, [msg]);
  const [pending, start] = useTransition();
  type PickKey = "labels" | "members" | "dates" | "cover" | "move" | "copy";
  const [pickState, setPickState] = useState<{ key: PickKey; el: HTMLElement } | null>(null);
  const pick = pickState?.key ?? null;
  // Toggle a picker anchored to the clicked button (like Trello's popovers).
  const openPick = (key: PickKey, el: HTMLElement | null) =>
    setPickState((cur) => (cur?.key === key || !el ? null : { key, el }));
  const setPick = (key: null) => { if (key === null) setPickState(null); };
  const PICK_TITLE: Record<PickKey, string> = { labels: "Labels", members: "Members", dates: "Dates", cover: "Cover", move: "Move card", copy: "Copy card" };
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

  if (closing) return null;
  return (
    <div className="modal-wrap">
      <Link href={closeHref} className="modal-scrim" aria-label="Close card" scroll={false} onClick={() => setClosing(true)} />
      <article className="modal modal-card" role="dialog" aria-modal="true" aria-labelledby="card-title">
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
            />
            <Link href={closeHref} className="icon-btn modal-tool" aria-label="Close card" scroll={false} onClick={() => setClosing(true)}><IconClose size={18} /></Link>
          </span>
        </div>
        {card.cover && (
          <div className="modal-cover-band"><span>Cover: thumbnail {card.cover.toUpperCase()}</span><small>The image shows here once thumbnails can be uploaded.</small></div>
        )}

        {/* Trello-style: the card on the left and Comments and activity on the right, each scrolling on its own. */}
        <div className="modal-body">
        <div className="modal-left">
        <header className="modal-head">
          <span className="card-code">{card.code}{card.template ? " · Template" : ""}</span>
          <div className="modal-title-row">
            <CompleteTick
              large
              on={complete}
              onToggle={editable ? () => {
                const next = !complete;
                setComplete(next);
                act(() => setCardComplete(card.id, next), next ? "Marked complete." : "Marked not complete.", undefined, () => setComplete(!next));
              } : undefined}
            />
            <h2 id="card-title">{chosenTitle || card.titleA || "Untitled"}</h2>
          </div>
          {card.archived && <p><span className="status status-bad archived-pill">Archived</span></p>}
          {editable && (
            <div className="card-toolbar" role="toolbar" aria-label="Add to this card">
              <button type="button" className={pick === "labels" ? "is-on" : ""} onClick={(e) => openPick("labels", e.currentTarget)}><IconTag size={15} /> Labels</button>
              <button type="button" className={tool?.key === "checklist" ? "is-on" : ""} onClick={(e) => openTool("checklist", e.currentTarget)}><IconCheckBox size={15} /> Checklist</button>
              <button type="button" className={pick === "members" ? "is-on" : ""} onClick={(e) => openPick("members", e.currentTarget)}><IconPeople size={15} /> Members</button>
              <button type="button" className={pick === "dates" ? "is-on" : ""} onClick={(e) => openPick("dates", e.currentTarget)}><IconCalendar size={15} /> Dates</button>
              <button type="button" className={tool?.key === "attach" ? "is-on" : ""} onClick={(e) => openTool("attach", e.currentTarget)}><IconPaperclip size={15} /> Attachment</button>
            </div>
          )}
          {tool?.key === "attach" && <AttachPopover cardId={card.id} anchor={tool.el} notify={notify} onClose={() => setTool(null)} />}
          {tool?.key === "checklist" && <AddChecklistPopover cardId={card.id} anchor={tool.el} notify={notify} onClose={() => setTool(null)} />}
          {pickState && (
            <Popover anchor={pickState.el} title={pickState.key === "labels" ? undefined : PICK_TITLE[pickState.key]} onClose={() => setPickState(null)} align={pickState.key === "cover" || pickState.key === "move" || pickState.key === "copy" ? "end" : "start"}>
              {pick === "labels" && <LabelsPanel cardId={card.id} boardId={boardId} labels={labels} selected={card.labelIds} canEdit={editable} onClose={() => setPickState(null)} onDone={pickDone} onFail={pickFail} />}
              {pick === "members" && <MemberPicker cardId={card.id} people={people} selected={card.memberIds} onDone={pickDone} onFail={pickFail} />}
              {pick === "dates" && <DuePicker cardId={card.id} due={card.due} onDone={(t) => { pickDone(t); setPick(null); }} onFail={pickFail} />}
              {pick === "cover" && <CoverPicker cardId={card.id} current={card.cover} onDone={pickDone} onFail={pickFail} />}
              {pick === "move" && <MovePicker cardId={card.id} boardId={boardId} onDone={(t) => { pickDone(t); setPick(null); }} onFail={pickFail} />}
              {pick === "copy" && <CopyPicker cardId={card.id} boardId={boardId} title={card.titleA} onDone={(t) => { pickDone(t); setPick(null); }} onFail={pickFail} />}
            </Popover>
          )}
          {(cardLabels.length > 0 || cardPeople.length > 0 || card.due || card.cover) && (
            <div className="card-chips">
              {cardPeople.length > 0 && (
                <div className="chip-group"><span className="chip-label">Members</span>
                  <span className="avatar-stack">{cardPeople.map((p) => <Avatar key={p.id} name={p.name} size={26} />)}</span>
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
              {card.due && <DueChip due={card.due} complete={complete} inDone={card.listKind === "done"} editable={editable} onOpen={(el) => openPick("dates", el)} />}
              {card.cover && (
                <div className="chip-group"><span className="chip-label">Cover</span><span className="badge">Thumbnail {card.cover.toUpperCase()}</span></div>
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

        {msg && (
          <p className={msg.kind === "bad" ? "field-error panel-msg" : "flash flash-ok panel-msg"} role={msg.kind === "bad" ? "alert" : "status"}>
            {msg.text}
            {msg.undo && <button type="button" className="btn btn-light btn-sm panel-undo" onClick={() => { const u = msg.undo; setMsg(null); u?.(); }}>Undo</button>}
          </p>
        )}

          <div className="modal-main">
            <Titles card={card} editable={editable} busy={pending}
              onSave={(a, b, c, chosen) => act(() => saveTitles(card.id, a, b, c, chosen), "Titles saved.")} />

            <FileSlot icon={<IconImage size={18} />} title="Thumbnails" note="JPG or PNG · at least 640 px wide · 16:9 · up to 10 MB"
              text="Upload thumbnails A, B and C and pick the one that ships. Uploads arrive in the next phase (file storage)." />

            <Description value={card.description} editable={editable} busy={pending}
              onSave={(v) => act(() => saveDescription(card.id, v), "Description saved.")} />

            <CustomFieldsSection cardId={card.id} boardId={boardId} fields={fields} values={card.fieldValues} people={people}
              editable={editable} canManage={canManage} notify={(k, t) => notify(k, t)} />

            <Checklists checklists={card.checklists} people={people} editable={editable} notify={notify} />

            <Attachments cardId={card.id} code={card.code} links={card.links} scripts={card.scripts} editable={editable} notify={notify} />

            <Render value={card.renderUrl} editable={editable} busy={pending}
              onSave={(v) => act(() => saveRender(card.id, v), v ? "Frame.io link checked and saved." : "Link removed.")} />

            <FileSlot icon={<IconShield size={18} />} title="Copyright check" note="Screenshot · needed before Ready to publish"
              text="Upload the copyright-check screenshot. It is never used as a thumbnail. Uploads arrive in the next phase." />

            <Published value={card.publishedUrl} editable={editable} busy={pending}
              onSave={(v) => act(() => savePublished(card.id, v), v ? "YouTube link saved." : "Link removed.")} />

          </div>

          <div className="modal-facts">
            {canEdit && card.archived && (
              <button type="button" className="side-action" disabled={pending} onClick={() => act(() => setCardArchived(card.id, false), "Card restored.")}>
                <IconMove size={16} /> Restore to the board
              </button>
            )}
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
          </div>
        </div>

        <aside className="modal-right" aria-label="Comments and activity">
          <CommentsPanel cardId={card.id} cardNumber={card.number} boardCode={boardCode} feed={card.feed} meId={meId}
            canComment={canEdit} canModerate={canManage} />
        </aside>
        </div>
      </article>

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
function Bay({ icon, title, note, children }: { icon: React.ReactNode; title: string; note?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="bay">
      <header className="bay-head">
        <span className="bay-icon">{icon}</span>
        <h3>{title}</h3>
        {note && <span className="bay-note">{note}</span>}
      </header>
      {children}
    </section>
  );
}

function Titles({ card, editable, busy, onSave }: {
  card: PanelCard; editable: boolean; busy: boolean;
  onSave: (a: string, b: string, c: string, chosen: "a" | "b" | "c") => void;
}) {
  const [t, setT] = useState({ a: card.titleA, b: card.titleB, c: card.titleC });
  const [chosen, setChosen] = useState<"a" | "b" | "c">(card.chosen ?? "a");
  const problems = { a: titleProblem(t.a) ?? (t.a.trim() ? null : "Title A is required."), b: titleProblem(t.b), c: titleProblem(t.c) };
  const dirty = t.a !== card.titleA || t.b !== card.titleB || t.c !== card.titleC || chosen !== (card.chosen ?? "a");
  const chosenEmpty = !t[chosen].trim();
  const valid = !problems.a && !problems.b && !problems.c && !chosenEmpty;

  return (
    <Bay icon={<IconTitle size={18} />} title="Titles" note={`Pick one · up to ${TITLE_MAX} characters · no < or >`}>
      <div className="title-opts">
        {(["a", "b", "c"] as const).map((k) => (
          <div key={k}>
            <label className={`title-opt${chosen === k ? " is-chosen" : ""}`}>
              <input type="radio" name="chosen-title" checked={chosen === k} disabled={!editable} onChange={() => setChosen(k)}
                aria-label={`Use title ${k.toUpperCase()}`} />
              <span className="opt">{k.toUpperCase()}</span>
              {editable ? (
                <input className="title-field" value={t[k]} maxLength={TITLE_MAX + 20} placeholder={k === "a" ? "Title A (required)" : `Title ${k.toUpperCase()} (optional)`}
                  onChange={(e) => setT({ ...t, [k]: e.target.value })} aria-label={`Title ${k.toUpperCase()}`} />
              ) : (
                <span className="title-text">{t[k] || <em>Empty</em>}</span>
              )}
              <span className={`counter${t[k].trim().length > TITLE_MAX ? " is-bad" : ""}`}>{t[k].trim().length}/{TITLE_MAX}</span>
            </label>
            {problems[k] && <p className="field-msg">{problems[k]}</p>}
          </div>
        ))}
      </div>
      {chosenEmpty && <p className="field-msg">The chosen title is empty. Write it or pick another one.</p>}
      {editable && (
        <div className="bay-actions">
          <button type="button" className="btn btn-dark btn-sm" disabled={!dirty || !valid || busy} onClick={() => onSave(t.a, t.b, t.c, chosen)}>Save titles</button>
          {dirty && <button type="button" className="btn-text btn-text-plain" onClick={() => { setT({ a: card.titleA, b: card.titleB, c: card.titleC }); setChosen(card.chosen ?? "a"); }}>Undo changes</button>}
        </div>
      )}
    </Bay>
  );
}

function Description({ value, editable, busy, onSave }: { value: string; editable: boolean; busy: boolean; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  // Shown with link chips; click the text (not a link) to edit, like Trello.
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setV(value); }, [value, editing]);
  const bytes = useMemo(() => byteLength(v), [v]);
  const over = v.length > DESCRIPTION_MAX || bytes > DESCRIPTION_MAX;
  const showEditor = editable && (editing || !value.trim());
  return (
    <Bay icon={<IconText size={18} />} title="Description"
      note={<span className={over ? "is-bad" : ""}>{v.length.toLocaleString("en-IN")} characters · {bytes.toLocaleString("en-IN")} / 5,000 bytes</span>}>
      {showEditor ? (
        <textarea className="area" rows={6} value={v} autoFocus={editing} onChange={(e) => setV(e.target.value)} placeholder="The YouTube description" aria-label="Description"
          onFocus={() => setEditing(true)}
          onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setV(value); setEditing(false); } }} />
      ) : (
        <div
          className={`textbox desc-view${editable ? " is-editable" : ""}`}
          role={editable ? "button" : undefined}
          tabIndex={editable ? 0 : undefined}
          title={editable ? "Click to edit" : undefined}
          onClick={() => editable && setEditing(true)}
          onKeyDown={(e) => { if (editable && e.key === "Enter" && e.target === e.currentTarget) { e.preventDefault(); setEditing(true); } }}
        >
          {value ? <LinkedText text={value} /> : <em className="muted-sm">No description yet.</em>}
        </div>
      )}
      {over && <p className="field-msg">YouTube allows 5,000 characters and 5,000 bytes. Emoji and some letters use 2 to 4 bytes each.</p>}
      {showEditor && (editing || v !== value) && (
        <div className="bay-actions">
          <button type="button" className="btn btn-dark btn-sm" disabled={over || busy || v === value} onClick={() => { onSave(v); setEditing(false); }}>Save description</button>
          <button type="button" className="btn-text btn-text-plain" onClick={() => { setV(value); setEditing(false); }}>Cancel</button>
        </div>
      )}
    </Bay>
  );
}

function Render({ value, editable, busy, onSave }: { value: string; editable: boolean; busy: boolean; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  const check = v.trim() ? checkFrameio(v) : null;
  const changed = v.trim() !== value;
  return (
    <Bay icon={<IconFilm size={18} />} title="Final render (Frame.io)" note="Paste the Frame.io share link">
      {value && !changed ? (
        <div className="link-field is-ok">
          <IconCheck size={16} />
          <span className="link-text">{value}</span>
          <a className="btn-link" href={value} target="_blank" rel="noopener noreferrer">Open</a>
        </div>
      ) : null}
      {editable && (
        <>
          <div className={`link-input${check && !check.ok ? " is-bad" : ""}`}>
            <IconLink size={16} />
            <input value={v} onChange={(e) => setV(e.target.value)} placeholder="https://f.io/…" aria-label="Frame.io share link" inputMode="url" spellCheck={false} />
          </div>
          {check && !check.ok && <p className="field-msg">{check.error}</p>}
          {changed && (
            <div className="bay-actions">
              <button type="button" className="btn btn-dark btn-sm" disabled={busy || Boolean(check && !check.ok)} onClick={() => onSave(v.trim())}>
                {v.trim() ? "Check and save" : "Remove link"}
              </button>
              <button type="button" className="btn-text btn-text-plain" onClick={() => setV(value)}>Undo</button>
            </div>
          )}
        </>
      )}
      {!editable && !value && <p className="muted-sm">No render link yet.</p>}
    </Bay>
  );
}

function Published({ value, editable, busy, onSave }: { value: string; editable: boolean; busy: boolean; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  const check = v.trim() ? checkYouTube(v) : null;
  const changed = v.trim() !== value;
  return (
    <Bay icon={<IconLink size={18} />} title="Published on YouTube" note="Add it once the video is live">
      {value && !changed && (
        <div className="link-field is-ok">
          <IconCheck size={16} />
          <span className="link-text">{value}</span>
          <a className="btn-link" href={value} target="_blank" rel="noopener noreferrer">Open</a>
        </div>
      )}
      {editable && (
        <>
          <div className={`link-input${check && !check.ok ? " is-bad" : ""}`}>
            <IconLink size={16} />
            <input value={v} onChange={(e) => setV(e.target.value)} placeholder="https://youtu.be/…" aria-label="YouTube link" inputMode="url" spellCheck={false} />
          </div>
          {check && !check.ok && <p className="field-msg">{check.error}</p>}
          {changed && (
            <div className="bay-actions">
              <button type="button" className="btn btn-dark btn-sm" disabled={busy || Boolean(check && !check.ok)} onClick={() => onSave(v.trim())}>
                {v.trim() ? "Save link" : "Remove link"}
              </button>
              <button type="button" className="btn-text btn-text-plain" onClick={() => setV(value)}>Undo</button>
            </div>
          )}
        </>
      )}
    </Bay>
  );
}

function FileSlot({ icon, title, note, text }: { icon: React.ReactNode; title: string; note: string; text: string }) {
  return (
    <Bay icon={icon} title={title} note={note}>
      <div className="dropzone dropzone-soon">{text}</div>
    </Bay>
  );
}
