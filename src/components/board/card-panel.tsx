"use client";

// The opened card (phase 4; new design P3, 2026-12-26): every section of a
// video with live checks. Each section saves on its own; the server checks
// again and so does the database. File slots (thumbnails, voice-over,
// copyright screenshots) upload to the private R2 bucket (card-files.tsx).
//
// The window: list, code and tools on top, the cover, then two columns that
// scroll on their own (the card, and Comments / Automations / Details), and
// the dark dock under it that picks the right column. Styles: card.css.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { addRenderLink, moveCard, removeRenderLink, saveDescription, savePublished, setCardArchived } from "@/app/(app)/b/actions";
import { runAiRewrite } from "@/app/(app)/b/ai-actions";
import { keepCard } from "@/app/(app)/b/menu-actions";
import { setCardComplete } from "@/app/(app)/b/phase46-actions";
import { Avatar } from "@/components/brand";
import {
  IconAlert, IconAudio, IconBolt, IconBullets, IconCalendar, IconCheck, IconCheckBox, IconChevron, IconClock, IconClose, IconComment, IconExternal,
  IconFields, IconFilm, IconHash, IconImage, IconLink, IconMove, IconNumbers, IconPaperclip, IconPencil, IconPeople, IconPlus, IconRepeat, IconShield, IconTag, IconText,
  IconTitle,
} from "@/components/icons";
import { CountUp } from "@/components/ui/count-up";
import { Button } from "@/components/ui/core/button";
import { PANEL_OUT, type Align } from "@/components/ui/core/floating";
import { IconButton, IconLink as OpenLink } from "@/components/ui/core/icon-button";
import { Menu, MenuItem, MenuLabel } from "@/components/ui/core/menu";
import { POPUP_OPEN } from "@/components/ui/core/overlay-open";
import { Popover } from "@/components/ui/core/popover";
import { Select } from "@/components/ui/core/select";
import { usePopup } from "@/components/ui/core/steps";
import { Toast } from "@/components/ui/core/toast";
import { growFromCard, justGrew } from "@/lib/card-motion";
import { byteLength, checkFrameio, checkYouTube, DESCRIPTION_MAX, readyMissing } from "@/lib/card-rules";
import type { CustomField, FieldValue } from "@/lib/custom-fields";
import { dueState, type Repeat } from "@/lib/due";
import type { StoredFile } from "@/lib/file-rules";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { colorName, type BoardLabel } from "@/lib/labels";
import { compactCount } from "@/lib/powerups";
import { rememberCard } from "@/lib/recent-cards";
import { AbSummary, AbTestDialog, type AiSuggestion } from "./ab-test";
import { CardButtons, type AutoButton } from "./automation-buttons";
import { CompleteTick } from "./board";
import { MultiFileSlot } from "./card-files";
import { LabelChip } from "./card-labels";
import { afterPopup, AiButton, CardRow, LinkInput, ProviderLogo, Section, type Notify } from "./card-parts";
import { CoverPicker, DuePicker, MemberPicker } from "./card-pickers";
import { RepeatPicker } from "./card-repeat";
import { AttachForm, Attachments, CardMenu, ChecklistForm, Checklists, downloadCardZip, type CardLink, type Checklist, type ScriptVersion } from "./card-sections";
import { VoiceButton } from "./card-voice";
import { CommentsPanel, type FeedItem } from "./comments-panel";
import { CustomFieldsSection } from "./custom-fields";
import { ExpiryCountdown } from "./expiry";
import { LabelsPanel } from "./labels-panel";
import { LinkedText } from "./linked-text";
import { ReferenceVideos, type ReferenceVideo } from "./reference-videos";

/** A small "i" in a circle for the Details tab. */
function IconInfoDot({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" aria-hidden="true">
      <circle cx="10" cy="10" r="7.25" /><path d="M10 9v4.5M10 6.5v.01" />
    </svg>
  );
}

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

type Pane = "comments" | "automations" | "details";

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
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), msg.undo ? 8000 : 5000);
    return () => clearTimeout(t);
  }, [msg]);
  const [abOpen, setAbOpen] = useState(false);
  // The right column, picked in the dock under the card. Clicking the open
  // one again hides it, so the card gets the full width.
  const [pane, setPane] = useState<Pane | null>("comments");
  // Remember this card in this browser for "Recently viewed" in the Attach popup.
  useEffect(() => {
    rememberCard({
      id: card.id, href: `/b/${boardCode}?card=${card.number}`, code: card.code,
      title: (card.chosen === "b" ? card.titleB : card.chosen === "c" ? card.titleC : card.titleA) || card.titleA || "Untitled",
      where: card.listName,
    });
  }, [card.id, card.number, card.code, card.titleA, card.titleB, card.titleC, card.chosen, card.listName, boardCode]);

  // Once the title scrolls out of view, a slim bar with the tick, the title
  // and "+ Add" slides down at the top of the card column.
  const titleRow = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const el = titleRow.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top < window.innerHeight / 2), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const [complete, setComplete] = useState(card.complete);
  useEffect(() => setComplete(card.complete), [card.complete]);

  // 04 Expanding cards: the window grows out of the clicked card (or, when the
  // loading outline already grew, appears in place without a second animation).
  const box = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (el && !growFromCard(el, card.number) && justGrew()) { el.style.animation = "none"; el.parentElement!.dataset.still = ""; }
  }, [card.number]);

  // Closing fades the window out at once; the board's address loads behind it.
  const [closing, setClosing] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!closing) return;
    const t = window.setTimeout(() => setGone(true), PANEL_OUT);
    return () => window.clearTimeout(t);
  }, [closing]);
  const popupWasOpen = useRef(false); // one click outside closes one thing: the popup first, then the card
  const close = useCallback(() => { setClosing(true); router.push(closeHref, { scroll: false }); }, [router, closeHref]);

  // The keyboard starts inside the window and goes back to the card on the board afterwards.
  useEffect(() => {
    const el = box.current;
    if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
    return () => { document.querySelector<HTMLElement>(`a[href$="card=${card.number}"]`)?.focus({ preventScroll: true }); };
  }, [card.number]);
  // Esc closes the top thing first: a popup, a dialog, a field being edited, then the card.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector(POPUP_OPEN)) return;
      const t = e.target as HTMLElement | null;
      if (t && ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const [pending, start] = useTransition();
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

  const editable = canEdit && !card.archived;
  // One small popup at a time, on the button that was clicked.
  const [pick, setPick] = useState<{ key: PickKey; el: HTMLElement; n: number } | null>(null);
  const open = (key: PickKey) => (e: React.MouseEvent<HTMLElement>) => {
    const el = e.currentTarget;
    setPick((cur) => ({ key, el, n: (cur?.n ?? 0) + 1 }));
  };
  const picker = (what: PickKey) => <CardPick what={what} card={card} boardId={boardId} labels={labels} people={people} editable={editable} notify={notify} />;
  const isOpen = (key: PickKey) => ({ "aria-haspopup": "dialog", "aria-expanded": pick?.key === key } as const);

  const cardLabels = card.labelIds.map((id) => labels.find((l) => l.id === id)).filter((l): l is BoardLabel => Boolean(l));
  const cardPeople = card.memberIds.map((id) => people.find((p) => p.id === id)).filter((p): p is { id: string; name: string } => Boolean(p));
  const current = lists.find((l) => l.id === card.listId);
  const missing = readyMissing({
    titleChosen: Boolean(card.chosen),
    thumbnailChosen: card.files.thumbChosen,
    description: Boolean(card.description.trim()),
    render: Boolean(card.renderUrl),
    copyright: card.files.copyright,
  });
  const canMoveTo = (l: PanelList) => l.id !== card.listId && (canManage || (l.kind !== "done" && current?.kind !== "done"));
  const title = (card.chosen === "b" ? card.titleB : card.chosen === "c" ? card.titleC : card.titleA) || card.titleA || "Untitled";

  function toggleComplete() {
    const next = !complete;
    setComplete(next);
    act(() => setCardComplete(card.id, next), next ? "Marked complete." : "Marked not complete.", undefined, () => setComplete(!next));
  }

  if (gone) return null;
  return (
    <div className="cd-layer" data-closing={closing || undefined} onKeyDown={keepTabInside}>
      <Link href={closeHref} className="cd-scrim" aria-label="Close card" tabIndex={-1} scroll={false}
        onPointerDown={() => { popupWasOpen.current = Boolean(document.querySelector(POPUP_OPEN)); }}
        onClick={(e) => { if (popupWasOpen.current) e.preventDefault(); else setClosing(true); }} />
      <article ref={box} className="cd" role="dialog" aria-modal="true" aria-labelledby="card-title" tabIndex={-1}>
        <header className="cd-top">
          {editable ? (
            <Select
              ariaLabel="List"
              className="cd-list"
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
            <span className="cd-list-name">{card.listName}</span>
          )}
          <span className="cd-code">{card.code}{card.template ? " · Template" : ""}</span>
          <span className="cd-top-end">
            {editable && <IconButton size="md" outlined label="Change cover" icon={<IconImage size={18} />} {...isOpen("cover")} onClick={open("cover")} />}
            <CardMenu cardId={card.id} boardId={boardId} code={boardCode} number={card.number} title={card.titleA} joined={card.memberIds.includes(meId)} template={card.template}
              canEdit={editable} canManage={canManage} notify={notify} onGone={close} />
            <IconButton size="md" outlined tooltip={false} label="Close card" icon={<IconClose size={18} />} onClick={close} />
          </span>
        </header>
        {card.cover && card.coverImg ? (
          <div className="cd-cover">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={card.coverImg} alt="" referrerPolicy="no-referrer" />
            {!card.coverIsUpload && <span>Preview from the card&apos;s YouTube video until thumbnail {card.cover.toUpperCase()} is uploaded</span>}
          </div>
        ) : card.cover && (
          <p className="cd-cover-none"><b>Cover: thumbnail {card.cover.toUpperCase()}</b> Upload thumbnail {card.cover.toUpperCase()} below and it shows here.</p>
        )}

        {/* the card on the left, comments and activity on the right, each scrolling on its own */}
        <div className="cd-body" data-solo={!pane || undefined}>
          <div className="cd-left">
            <div className="cd-bar-place">
              <div className="cd-bar" data-on={stuck || undefined} inert={!stuck}>
                <CompleteTick on={complete} onToggle={editable && stuck ? toggleComplete : undefined} />
                <span className="cd-bar-title">{title}</span>
                {editable && <AddMenu trigger={<Button size="sm" icon={<IconPlus size={16} />}>Add</Button>} picker={picker} cardId={card.id} repeater={card.repeaterOn} align="end" />}
              </div>
            </div>

            <div className="cd-head">
              <div className="cd-title" ref={titleRow}>
                <CompleteTick large on={complete} onToggle={editable ? toggleComplete : undefined} />
                <h2 id="card-title">{title}</h2>
              </div>
              {card.archived && <p><span className="cd-tag" data-tone="bad">Archived</span></p>}
              {editable && (
                <div className="cd-tools" role="toolbar" aria-label="Add to this card">
                  <AddMenu trigger={<Button size="md" icon={<IconPlus size={16} />}>Add</Button>} picker={picker} cardId={card.id} repeater={card.repeaterOn} />
                  <Button size="md" icon={<IconTag size={16} />} {...isOpen("labels")} onClick={open("labels")}>Labels</Button>
                  <Button size="md" icon={<IconCheckBox size={16} />} {...isOpen("checklist")} onClick={open("checklist")}>Checklist</Button>
                  <Button size="md" icon={<IconPeople size={16} />} {...isOpen("members")} onClick={open("members")}>Members</Button>
                  <Button size="md" icon={<IconPaperclip size={16} />} {...isOpen("attach")} onClick={open("attach")}>Attachment</Button>
                  <Button size="md" icon={<IconTitle size={16} />} aria-haspopup="dialog" onClick={() => setAbOpen(true)}>A/B test</Button>
                </div>
              )}
              {(cardLabels.length > 0 || cardPeople.length > 0 || card.due || card.repeatText || editable) && (
                <div className="cd-facts">
                  {cardPeople.length > 0 && (
                    <Fact name="Members">
                      <span className="cd-faces">{cardPeople.map((p) => <Avatar key={p.id} name={p.name} size={32} />)}</span>
                      {editable && <button type="button" className="cd-plus" data-round="" aria-label="Add or remove members" onClick={open("members")}><IconPlus size={16} /></button>}
                    </Fact>
                  )}
                  {cardLabels.length > 0 && (
                    <Fact name="Labels">
                      {cardLabels.map((l) => (
                        editable
                          ? <button key={l.id} type="button" className="cd-label" aria-label={`Label ${l.name || colorName(l.color)}. Change labels`} onClick={open("labels")}><LabelChip name={l.name} color={l.color} /></button>
                          : <span key={l.id} className="cd-label"><LabelChip name={l.name} color={l.color} /></span>
                      ))}
                      {editable && <button type="button" className="cd-plus" aria-label="Add a label" onClick={open("labels")}><IconPlus size={16} /></button>}
                    </Fact>
                  )}
                  {(card.due || editable) && (
                    <Fact name="Due date">
                      <DueChip due={card.due} complete={complete} inDone={card.listKind === "done"} editable={editable} onOpen={open("dates")} />
                    </Fact>
                  )}
                  {card.repeatText && (
                    <Fact name="Repeats">
                      <button type="button" className="cd-chip" disabled={!editable} onClick={open("repeat")}><IconRepeat size={16} /> {card.repeatText}</button>
                    </Fact>
                  )}
                </div>
              )}
            </div>

            <div className="cd-main">
              <p className="cd-gate" data-ok={!missing.length || undefined}>
                {missing.length ? <IconAlert size={16} /> : <IconCheck size={16} />}
                {missing.length
                  ? <span><b>Not ready to publish yet.</b> Missing: {missing.join(", ")}.</span>
                  : <span><b>Ready to publish.</b> Every required section is complete.</span>}
              </p>
              {card.expiry && (
                <ExpiryCountdown at={card.expiry.at} reason={card.expiry.reason} keeps={card.expiry.keeps} canKeep={canManage} busy={pending}
                  onKeep={() => act(async () => { const r = await keepCard(card.id); return r.ok ? { ok: true } : r; }, "Kept for 15 more days.")}
                  onDownload={() => void downloadCardZip(card.id, notify)} />
              )}

              <Section icon={<IconTitle size={18} />} title="Titles and thumbnails" note="A/B test pairs · the marked pair ships"
                end={<Button size="sm" onClick={() => setAbOpen(true)}>Open A/B test</Button>}>
                <AbSummary thumbs={card.uploads.thumbs} titles={{ a: card.titleA, b: card.titleB, c: card.titleC }}
                  cover={card.cover} titleChosen={card.chosen} onOpen={() => setAbOpen(true)} />
              </Section>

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
                editable={editable} canManage={canManage} notify={notify} />

              <Checklists checklists={card.checklists} people={people} editable={editable} notify={notify} />

              <Attachments cardId={card.id} code={card.code} links={card.links} scripts={card.scripts} editable={editable} notify={notify}
                coverImg={card.cover && !card.coverIsUpload ? card.coverImg : null} uploads={card.uploads.files} />

              <Section icon={<IconAudio size={18} />} title="Voice-over" note="MP3, WAV, M4A, OGG · many files · up to 30 MB each"
                end={card.voiceOn && editable ? <VoiceButton cardId={card.id} boardId={boardId} script={card.script} allowed={card.ai.allowed} notify={notify} /> : undefined}>
                <MultiFileSlot cardId={card.id} slot="audio" files={card.uploads.audio} editable={editable} notify={notify}
                  empty="Upload the voice-over" more="Add more voice-over files" />
              </Section>

              <RenderLinks links={card.renderLinks} editable={editable} busy={pending}
                onAdd={(v, done) => act(() => addRenderLink(card.id, v), "Frame.io link checked and saved.", done)}
                onRemove={(v) => act(() => removeRenderLink(card.id, v), "Link removed.")} />

              <Section icon={<IconShield size={18} />} title="Copyright check" note="Screenshots · any image · needed before Ready to publish">
                <MultiFileSlot cardId={card.id} slot="copyright" files={card.uploads.copyright} editable={editable} notify={notify}
                  empty="Upload the copyright-check screenshots" more="Add more screenshots" />
              </Section>

              <Published value={card.publishedUrl} editable={editable} busy={pending} yt={card.publishedUrl ? card.yt : null}
                onSave={(v, done) => act(() => savePublished(card.id, v), v ? "YouTube link saved." : "Link removed.", done)} />

              {canEdit && card.archived && (
                <Button full icon={<IconMove size={16} />} disabled={pending} onClick={() => act(() => setCardArchived(card.id, false), "Card restored.")}>Restore to the board</Button>
              )}
            </div>
          </div>

          {pane === "comments" && (
            <aside className="cd-right" aria-label="Comments and activity">
              <CommentsPanel cardId={card.id} cardNumber={card.number} boardCode={boardCode} feed={card.feed} meId={meId} canComment={canEdit} canModerate={canManage} />
            </aside>
          )}
          {pane === "automations" && (
            <aside className="cd-right" aria-label="Automations">
              <div className="cd-side-head"><IconBolt size={18} /><h3>Automations</h3></div>
              {buttons.length > 0 && canEdit
                ? <CardButtons buttons={buttons} cardId={card.id} canEdit={editable} />
                : <p className="ui-help">{canEdit
                    ? "No card buttons on this board yet. A manager adds them in the board's Automations menu; each one runs its steps on this card in one click."
                    : "Card buttons are for people who can edit this board."}</p>}
            </aside>
          )}
          {pane === "details" && (
            <aside className="cd-right" aria-label="Details">
              <div className="cd-side-head"><IconInfoDot size={18} /><h3>Details</h3></div>
              <div className="cd-side-group">
                <h4>Sections</h4>
                <ul className="cd-checks">
                  {([
                    ["Titles", card.chosen], ["Thumbnail", card.files.thumbChosen], ["Description", card.description.trim()], ["Script", card.script.trim()],
                    ["Voice-over", card.files.audio], ["Render", card.renderUrl], ["Copyright", card.files.copyright],
                  ] as const).map(([name, ok]) => (
                    <li key={name} data-ok={Boolean(ok) || undefined}><span aria-hidden="true"><IconCheck size={12} /></span>{name}<span className="sr-only">{ok ? ": done" : ": not done"}</span></li>
                  ))}
                </ul>
              </div>
              <div className="cd-side-group">
                <h4>Created</h4>
                <p>{card.createdBy} · {card.createdAt}</p>
              </div>
            </aside>
          )}
        </div>
      </article>
      <CardDock pane={pane} onPane={setPane} />

      {pick && (
        <Popover key={pick.n} anchor={pick.el} title={PICKS[pick.key].bare ? undefined : PICKS[pick.key].title} label={PICKS[pick.key].title} size={PICKS[pick.key].size}
          align={PICKS[pick.key].align} onClose={() => setPick(null)}>
          {picker(pick.key)}
        </Popover>
      )}
      <AbTestDialog open={abOpen} onClose={() => setAbOpen(false)}
        cardId={card.id} editable={editable} thumbs={card.uploads.thumbs} cover={card.cover}
        titles={{ a: card.titleA, b: card.titleB, c: card.titleC }} titleChosen={card.chosen} description={card.description}
        ai={card.ai} notify={notify}
        scriptWords={(() => { const t = (card.scripts[0]?.body ?? card.script).trim(); return t ? t.split(/\s+/).length : 0; })()}
        scriptName={card.scripts[0]?.fileName ?? ""} />
      <Toast kind={msg?.kind} text={msg?.text ?? null} onClose={() => setMsg(null)}
        action={msg?.undo && <Button size="sm" onClick={() => { const u = msg.undo; setMsg(null); u?.(); }}>Undo</Button>} />
    </div>
  );
}

/** Tab goes round inside the window (and its dock), never to the board behind it. */
function keepTabInside(e: React.KeyboardEvent<HTMLElement>) {
  if (e.key !== "Tab" || !e.currentTarget.contains(e.target as Node)) return; // a popup looks after its own keys
  const stops = [...e.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex='0']")]
    .filter((el) => el.tabIndex >= 0 && el.offsetParent !== null && !el.closest("[inert]"));
  const now = document.activeElement;
  if (!e.shiftKey && now === stops.at(-1)) { e.preventDefault(); stops[0].focus(); }
  if (e.shiftKey && (now === stops[0] || (now as HTMLElement | null)?.classList.contains("cd"))) { e.preventDefault(); stops.at(-1)?.focus(); }
}

// ---------------------------------------------------------------- what the buttons open
type PickKey = "labels" | "members" | "dates" | "checklist" | "attach" | "cover" | "repeat";
const PICKS: Record<PickKey, { title: string; size?: "md" | "lg"; align?: Align; bare?: boolean }> = {
  labels: { title: "Labels", bare: true }, // brings its own heading: it has three screens
  members: { title: "Members" },
  dates: { title: "Dates" },
  checklist: { title: "Add checklist" },
  attach: { title: "Attach", size: "lg" },
  cover: { title: "Cover", align: "end" },
  repeat: { title: "Repeat card" },
};

function CardPick({ what, card, boardId, labels, people, editable, notify }: {
  what: PickKey; card: PanelCard; boardId: string; labels: BoardLabel[]; people: { id: string; name: string }[]; editable: boolean; notify: Notify;
}) {
  const popup = usePopup();
  const ok = (text: string) => notify("ok", text);
  const bad = (text: string) => notify("bad", text);
  const okAndShut = (text: string) => { ok(text); popup.close(); };
  switch (what) {
    case "labels": return <LabelsPanel cardId={card.id} boardId={boardId} labels={labels} selected={card.labelIds} canEdit={editable} onBack={popup.step ? popup.back : undefined} onClose={popup.close} onDone={ok} onFail={bad} />;
    case "members": return <MemberPicker cardId={card.id} people={people} selected={card.memberIds} onDone={ok} onFail={bad} />;
    case "dates": return <DuePicker cardId={card.id} due={card.due} more={{ start: card.start, repeat: card.repeat, reminder: card.reminder }} onDone={okAndShut} onFail={bad} />;
    case "checklist": return <ChecklistForm cardId={card.id} notify={notify} onDone={popup.close} />;
    case "attach": return <AttachForm cardId={card.id} notify={notify} onDone={popup.close} />;
    case "cover": return <CoverPicker cardId={card.id} current={card.cover} onDone={ok} onFail={bad} />;
    case "repeat": return <RepeatPicker cardId={card.id} onDone={okAndShut} onFail={bad} />;
  }
}

/** "+ Add": everything a card can get. Each one opens inside the same popup, with a back arrow. */
function AddMenu({ trigger, picker, cardId, repeater, align }: {
  trigger: React.ReactElement; picker: (what: PickKey) => React.ReactNode; cardId: string; repeater: boolean; align?: Align;
}) {
  const step = (key: PickKey) => ({ title: PICKS[key].title, bare: PICKS[key].bare, content: picker(key) });
  const goTo = (id: string, block: ScrollLogicalPosition, focus: boolean) => afterPopup(() => {
    const el = document.getElementById(id);
    el?.scrollIntoView({ block, behavior: "smooth" });
    if (focus) el?.focus({ preventScroll: true });
  });
  return (
    <Menu label="Add to card" width={340} align={align} trigger={trigger}
      steps={{ labels: step("labels"), dates: step("dates"), checklist: step("checklist"), members: step("members"), attach: step("attach"), repeat: step("repeat") }}>
      <MenuLabel>Add to card</MenuLabel>
      <MenuItem icon={<IconTag size={18} />} note="Sort and prioritise" step="labels">Labels</MenuItem>
      <MenuItem icon={<IconCalendar size={18} />} note="Due date and time" step="dates">Dates</MenuItem>
      <MenuItem icon={<IconCheckBox size={18} />} note="Add subtasks" step="checklist">Checklist</MenuItem>
      <MenuItem icon={<IconPeople size={18} />} note="Assign people" step="members">Members</MenuItem>
      <MenuItem icon={<IconPaperclip size={18} />} note="Files and links" step="attach">Attachment</MenuItem>
      <MenuItem icon={<IconFilm size={18} />} note="YouTube link" onSelect={() => goTo(`ref-add-${cardId}`, "center", true)}>Reference video</MenuItem>
      <MenuItem icon={<IconFields size={18} />} note="Priority, editor, level" onSelect={() => goTo("cf-title", "center", false)}>Custom fields</MenuItem>
      {repeater && <MenuItem icon={<IconRepeat size={18} />} note="Copy on a schedule" step="repeat">Repeat</MenuItem>}
    </Menu>
  );
}

// ---------------------------------------------------------------- under the title
function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  return <div className="cd-fact"><span className="cd-fact-name">{name}</span><div className="cd-fact-row">{children}</div></div>;
}

// The due date (like Trello): the date and time, a tag (Complete in green once
// the card is ticked, Overdue in red, Due soon in amber); a click opens Dates.
const DUE_TAG = { done: ["Complete", "ok"], overdue: ["Overdue", "bad"], soon: ["Due soon", "soon"], later: null } as const;

function DueChip({ due, complete, inDone, editable, onOpen }: {
  due: string | null; complete: boolean; inDone: boolean; editable: boolean; onOpen: (e: React.MouseEvent<HTMLElement>) => void;
}) {
  if (!due) return <button type="button" className="cd-chip" data-empty="" onClick={onOpen}><IconCalendar size={16} /> Add a due date</button>;
  const tag = DUE_TAG[complete ? "done" : dueState(due, inDone)];
  const inner = <>{fmtDateTime(due)}{tag && <span className="cd-tag" data-tone={tag[1]}>{tag[0]}</span>}</>;
  return editable
    ? <button type="button" className="cd-chip" aria-label={`Due ${fmtDateTime(due)}${tag ? `, ${tag[0]}` : ""}. Change the due date`} onClick={onOpen}>{inner}<IconChevron size={16} className="cd-caret" /></button>
    : <span className="cd-chip">{inner}</span>;
}

// ---------------------------------------------------------------- dock
/** Comments, Automations, Details: the same dark dock as on the board, under the window. */
function CardDock({ pane, onPane }: { pane: Pane | null; onPane: (p: Pane | null) => void }) {
  const tabs = useRef<Partial<Record<Pane, HTMLButtonElement | null>>>({});
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);
  const place = useCallback(() => {
    const el = pane && tabs.current[pane];
    setThumb(el ? { left: el.offsetLeft, width: el.offsetWidth } : null);
  }, [pane]);
  useLayoutEffect(() => { place(); }, [place]);
  useEffect(() => {
    window.addEventListener("resize", place);
    void document.fonts?.ready.then(place); // tab widths change once the font has loaded
    return () => window.removeEventListener("resize", place);
  }, [place]);
  return (
    <nav className="sh-dock cd-dock" aria-label="Card panels">
      <div className="sh-dock-pages">
        {thumb && <span className="sh-dock-thumb" style={{ transform: `translateX(${thumb.left}px)`, width: thumb.width }} aria-hidden="true" />}
        {([
          ["comments", "Comments", <IconComment key="c" size={18} />],
          ["automations", "Automations", <IconBolt key="a" size={18} />],
          ["details", "Details", <IconInfoDot key="d" size={18} />],
        ] as const).map(([k, label, icon]) => (
          <button key={k} type="button" ref={(el) => { tabs.current[k] = el; }} className="sh-dock-btn" data-on={pane === k || undefined} aria-label={label} aria-pressed={pane === k}
            title={pane === k ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} onClick={() => onPane(pane === k ? null : k)}>
            <span className="sh-dock-icon">{icon}</span><span className="sh-dock-text">{label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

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
    <AiButton busy={generating} disabled={!ai.allowed || !ai.ready || Boolean(ai.missing) || generating || busy} onClick={generate}
      title={!ai.allowed ? "AI is not switched on for you. Ask an admin to turn it on in Admin > People." : !ai.ready ? "Add OPENAI_API_KEY to the server settings first" : ai.missing ? `Add ${ai.missing} first` : "Write the description with AI from the thumbnails and the script"}>
      {generating ? "Generating…" : "Generate"}
    </AiButton>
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
  const tool = (label: string, icon: React.ReactNode, onClick: () => void) => <IconButton label={label} tooltipSide="top" icon={icon} onClick={onClick} />;
  return (
    <Section icon={<IconText size={18} />} title="Description"
      note={editing || showEditor ? <span data-bad={over || undefined}>{v.length.toLocaleString("en-IN")} characters · {bytes.toLocaleString("en-IN")} / 5,000 bytes</span> : undefined}
      end={editable ? (
        <>
          {unsaved && <span className="cd-tag" data-tone="soon">Unsaved changes</span>}
          {aiButton}
          {!editing && !showEditor && <Button size="sm" aria-label="Edit description" onClick={open}>Edit</Button>}
        </>
      ) : undefined}>
      {showEditor ? (
        <div className="cd-editor" data-open={editing || undefined}>
          {editing && (
            <div className="cd-editor-tools" role="toolbar" aria-label="Description tools">
              {tool("Bulleted list", <IconBullets size={16} />, () => prefixLines(() => "• "))}
              {tool("Numbered list", <IconNumbers size={16} />, () => prefixLines((i) => `${i + 1}. `))}
              <i aria-hidden="true" />
              {tool("Chapter time (YouTube chapters)", <IconClock size={16} />, () => atLineStart("00:00 "))}
              {tool("Link", <IconLink size={16} />, () => insert("https://", 8, 0))}
              {tool("Hashtag", <IconHash size={16} />, () => insert("#", 1, 0))}
              <Button size="sm" kind="quiet" aria-expanded={help} onClick={() => setHelp(!help)}>Formatting help</Button>
            </div>
          )}
          <textarea ref={box} rows={editing ? 10 : 4} value={v} autoFocus={editing} placeholder="Add the YouTube description…" aria-label="Description"
            onChange={(e) => change(e.target.value)}
            onFocus={() => setEditing(true)}
            onKeyDown={(e) => {
              if (e.key === "Escape") { e.stopPropagation(); setEditing(false); setHelp(false); } // keeps the draft
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !over && v !== value) { e.preventDefault(); save(); }
            }} />
          {help && (
            <div className="cd-editor-help">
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
          className="cd-text"
          data-editable={editable || undefined}
          data-empty={!value || undefined}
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
          {value ? <LinkedText text={value} /> : draft !== null ? "No saved description yet. Open Edit to finish your draft." : "No description yet."}
        </div>
      )}
      {over && <p className="ui-error">YouTube allows 5,000 characters and 5,000 bytes. Emoji and some letters use 2 to 4 bytes each.</p>}
      {editing && (
        <div className="cd-acts">
          <Button size="sm" onClick={discard}>Discard changes</Button>
          <Button size="sm" kind="primary" disabled={busy || over || v === value} onClick={save}>Save</Button>
        </div>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------- links (render, published)
const openRow = (url: string) => <OpenLink outlined label="Open" name={`Open ${url}`} href={url} target="_blank" rel="noopener noreferrer" icon={<IconExternal size={16} />} />;
const logoTile = (url: string) => <span className="cd-tile" data-logo=""><ProviderLogo url={url} size={22} /></span>;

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
    <Section icon={<ProviderLogo url="https://f.io/" size={18} />} title="Final render (Frame.io)"
      note={links.length > 1 ? `${links.length} links` : "Paste the Frame.io share link"}
      end={editable && links.length > 0 && !adding ? <Button size="sm" icon={<IconPlus size={16} />} onClick={() => setAdding(true)}>Add another link</Button> : undefined}>
      {links.length > 0 && (
        <ul className="cd-rows">
          {links.map((u, i) => (
            <CardRow key={u} tile={logoTile(u)} name={u} href={u} meta={<>{i === 0 && links.length > 1 && <span className="cd-tag" data-tone="ok">Main</span>}Frame.io</>}
              acts={<>
                {openRow(u)}
                {editable && <IconButton outlined label="Remove" aria-description={u} icon={<IconClose size={16} />} disabled={busy} onClick={() => onRemove(u)} />}
              </>} />
          ))}
        </ul>
      )}
      {showInput && (
        <>
          <LinkInput logo={<ProviderLogo url="https://f.io/" size={18} />} bad={Boolean(result && !result.ok)} value={v} onChange={(e) => setV(e.target.value)}
            placeholder="https://f.io/…" aria-label="Frame.io share link" autoFocus={adding}
            onKeyDown={(e) => {
              if (e.key === "Escape" && adding) { e.stopPropagation(); cancel(); }
              if (e.key === "Enter") { e.preventDefault(); save(); }
            }} />
          {result && !result.ok && <p className="ui-error">{result.error}</p>}
          {(v.trim() || adding) && (
            <div className="cd-acts">
              <Button size="sm" onClick={cancel}>Cancel</Button>
              <Button size="sm" kind="primary" disabled={busy || !ok} onClick={save}>Check and save</Button>
            </div>
          )}
        </>
      )}
      {!editable && links.length === 0 && <p className="ui-help">No render link yet.</p>}
    </Section>
  );
}

/** The live video's link, and its numbers when the YouTube stats Power-Up is on. */
function Published({ value, editable, busy, yt, onSave }: {
  value: string; editable: boolean; busy: boolean; yt: PanelCard["yt"]; onSave: (v: string, done: () => void) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(value);
  useEffect(() => { if (!editing) setV(value); }, [value, editing]);
  const result = v.trim() ? checkYouTube(v) : null;
  const bad = Boolean(result && !result.ok);
  const changed = v.trim() !== value;
  const cancel = () => { setV(value); setEditing(false); };
  const save = () => onSave(v.trim(), () => setEditing(false));
  return (
    <Section icon={<ProviderLogo url="https://youtu.be/" size={18} />} title="Published on YouTube" note="Add it once the video is live">
      {value && !editing && (
        <ul className="cd-rows">
          <CardRow tile={logoTile(value)} name={value} href={value} meta="YouTube"
            acts={<>
              {openRow(value)}
              {editable && <IconButton outlined label="Edit" aria-description="Published on YouTube" icon={<IconPencil size={16} />} onClick={() => setEditing(true)} />}
            </>} />
        </ul>
      )}
      {editable && (editing || !value) && (
        <>
          <LinkInput logo={<ProviderLogo url="https://youtu.be/" size={18} />} bad={bad} value={v} onChange={(e) => setV(e.target.value)}
            placeholder="https://youtu.be/…" aria-label="YouTube link" autoFocus={editing}
            onKeyDown={(e) => {
              if (e.key === "Escape" && editing) { e.stopPropagation(); cancel(); }
              if (e.key === "Enter" && changed && !bad) { e.preventDefault(); save(); }
            }} />
          {result && !result.ok && <p className="ui-error">{result.error}</p>}
          {(changed || editing) && (
            <div className="cd-acts">
              <Button size="sm" onClick={cancel}>Cancel</Button>
              <Button size="sm" kind="primary" disabled={busy || !changed || bad} onClick={save}>{v.trim() ? "Save link" : "Remove link"}</Button>
            </div>
          )}
        </>
      )}
      {!editable && !value && <p className="ui-help">Not published yet.</p>}
      {yt && <YoutubeStats yt={yt} />}
    </Section>
  );
}

/** YouTube stats Power-Up: the published video's numbers. */
function YoutubeStats({ yt }: { yt: NonNullable<PanelCard["yt"]> }) {
  const exact = (n: number | null) => (n == null ? "Hidden" : n.toLocaleString("en-IN"));
  return (
    <div className="cd-stats" aria-label="YouTube stats">
      {([["Views", yt.views], ["Likes", yt.likes], ["Comments", yt.comments]] as const).map(([k, v]) => (
        <div key={k} title={`${k}: ${exact(v)}`}><small>{k}</small><b>{v == null ? "–" : <CountUp value={v} format={compactCount} />}</b></div>
      ))}
      <p>From YouTube, <time dateTime={yt.fetchedAt} title={fmtDateTime(yt.fetchedAt)}>{fmtAgo(yt.fetchedAt)}</time></p>
    </div>
  );
}
