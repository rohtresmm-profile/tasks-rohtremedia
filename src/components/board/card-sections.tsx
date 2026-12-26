"use client";

// Sections and popups of the opened card (card-panel.tsx):
//   Attachments   links (YouTube, Frame.io, any site) and files (.txt scripts as
//                 text; every other file uploaded to R2), detected automatically
//   Checklists    items with due date, assignee and a menu (Convert to card, Delete)
//   CardMenu      the ⋯ in the card header: Join, Move, Copy, Make template, Share,
//                 Archive, Delete. Move, Copy and Delete open inside the same menu.
//   AttachForm, ChecklistForm   what "Attachment" and "Checklist" open
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { setCardArchived } from "@/app/(app)/b/actions";
import { zipCheck } from "@/app/(app)/b/export-actions";
import {
  addAttachmentLink, addChecklist, addChecklistItem, convertItemToCard, deleteCardLink, deleteChecklist, deleteChecklistItem, deleteScriptVersion,
  joinCard, restoreChecklistItem, restoreScriptVersion, saveScriptVersion, setCardTemplate, updateCardLink, updateChecklist,
  updateChecklistItem,
} from "@/app/(app)/b/phase46-actions";
import { Avatar } from "@/components/brand";
import {
  IconArchive, IconCheckBox, IconClock, IconCopy, IconDownload, IconExternal, IconLink, IconMore, IconMove, IconPaperclip, IconPeople,
  IconPlus, IconShare, IconSlate, IconTrash, IconZip,
} from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { Dialog } from "@/components/ui/core/dialog";
import { IconButton, IconLink as OpenLink } from "@/components/ui/core/icon-button";
import { Menu, MenuItem, MenuLabel, MenuLine } from "@/components/ui/core/menu";
import { Popover } from "@/components/ui/core/popover";
import { Row } from "@/components/ui/core/row";
import { usePopup } from "@/components/ui/core/steps";
import { DateCalendar } from "@/components/ui/date-calendar";
import { relTime } from "@/lib/activity";
import { scriptStats } from "@/lib/card-rules";
import { dueShort, dueState } from "@/lib/due";
import { checkUpload, isVideoFile, videoRefusal, type StoredFile } from "@/lib/file-rules";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { detectLink, PROVIDER_NAME, providerOf } from "@/lib/link-kind";
import { readRecentCards, type RecentCard } from "@/lib/recent-cards";
import { useDragSort } from "@/lib/use-drag-sort";
import { UploadedFileRow, uploadToCard } from "./card-files";
import { Ask, CardRow, LinkInput, ProviderLogo, RowMenu, Section, WithPopup, type Notify } from "./card-parts";
import { CopyPicker, MovePicker } from "./card-pickers";
import { DeleteCardConfirm } from "./delete-card";

export type CardLink = { id: string; kind: "video" | "short" | "link"; title: string; url: string; createdAt: string };
export type ScriptVersion = { id: string; body: string; source: "paste" | "upload"; fileName: string; createdAt: string; by: string };
export type ChecklistItem = { id: string; text: string; done: boolean; position: number; due: string | null; assignee: string | null };
export type Checklist = { id: string; title: string; hideChecked: boolean; items: ChecklistItem[] };
type Person = { id: string; name: string };

const sizeText = (n: number) => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(2)} GB` : n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** "Download card (ZIP)": checks first (clear message on problems), then lets the browser download it. */
export async function downloadCardZip(cardId: string, notify: Notify) {
  const r = await zipCheck(cardId);
  if (!r.ok) { notify("bad", r.error); return; }
  notify("ok", r.files
    ? `Downloading the card as a ZIP: ${r.files} file${r.files === 1 ? "" : "s"} (${sizeText(r.bytes)}) plus card.txt and the script. Your browser shows the progress.`
    : "Downloading the card as a ZIP: card.txt and the script (the card has no stored files).");
  const a = document.createElement("a");
  a.href = r.url;
  a.download = "";
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function useRun(notify: Notify) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, okText?: string, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) { notify("bad", r.error ?? "Something went wrong."); router.refresh(); }
      else { if (okText) notify("ok", okText); after?.(); } // the action refreshed the page already
    });
  return { pending, run, router, start };
}

// ================================================================ Attachments
// One section, like Trello: links (any site) and files. The type is detected
// automatically. YouTube and Frame.io links show their logo and real title.
// Files: .txt scripts are stored as text (the newest is the current script,
// 3 older ones are kept). Every other file (images, audio, PDFs, documents)
// is uploaded to file storage (Phase 5, R2). Videos stay on Frame.io.

const SHOW_FIRST = 4;

const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };

type Run = (fn: () => Promise<{ ok: boolean; error?: string }>, okText?: string, after?: () => void) => void;

/** .txt files become script versions; other files are stored with the card. Videos are refused at once (they stay on Frame.io). */
async function attachFiles(cardId: string, list: FileList | null, notify: Notify, run: Run) {
  for (const f of Array.from(list ?? [])) {
    if (isVideoFile(f.name, f.type)) {
      notify("bad", videoRefusal(f.name));
      continue;
    }
    if (/\.txt$/i.test(f.name)) {
      if (f.size > 1_000_000) { notify("bad", `${f.name} is too large (1 MB at most).`); continue; }
      const body = await f.text();
      if (!body.trim()) { notify("bad", `${f.name} is empty.`); continue; }
      run(() => saveScriptVersion(cardId, body, "upload", f.name), `${f.name} attached as the current script.`);
    } else {
      const fit = checkUpload("file", f.name, f.type, f.size);
      if (!fit.ok) { notify("bad", fit.error); continue; }
      notify("ok", `Uploading ${f.name}…`);
      run(() => uploadToCard(cardId, "file", f), `${f.name} attached.`);
    }
  }
}

export function AttachForm({ cardId, onDone, notify }: { cardId: string; onDone: () => void; notify: Notify }) {
  const { pending, run } = useRun(notify);
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  // "Recently viewed": cards opened lately in this browser (Trello-style), not this one.
  const [recent, setRecent] = useState<RecentCard[]>([]);
  useEffect(() => { setRecent(readRecentCards().filter((c) => c.id !== cardId)); }, [cardId]);
  const typed = url.trim();
  const looksLikeLink = /^(https?:\/\/|www\.)/i.test(typed);
  const info = typed && looksLikeLink ? detectLink(url) : null;
  const needle = !looksLikeLink && !picked ? typed.toLowerCase() : "";
  const shown = recent.filter((c) => !needle || `${c.code} ${c.title} ${c.where}`.toLowerCase().includes(needle)).slice(0, 6);
  const insert = () => { if (info?.ok) run(() => addAttachmentLink(cardId, url, text), "Attached.", onDone); };
  const pick = (c: RecentCard) => {
    setPicked(c.id);
    setUrl(`${window.location.origin}${c.href}`);
    setText(`${c.code} ${c.title}`.slice(0, 300));
  };
  return (
    <div className="bd-form">
      <div className="ui-field">
        <span>A file from your computer</span>
        <label className="ui-btn cd-file-btn" data-kind="secondary" data-size="md">
          <span className="ui-btn-label">Choose a file</span>
          <input type="file" className="sr-only" multiple
            onChange={(e) => { const files = e.target.files; void attachFiles(cardId, files, notify, run); onDone(); }} />
        </label>
        <small>Or drop files on the Attachments section. A .txt file becomes the card&apos;s script. Images, audio, PDFs and other files up to 250 MB are stored with the card. Videos stay on Frame.io: paste their link below.</small>
      </div>
      <div className="ui-row-line" role="separator" />
      <label className="ui-field">
        <span>Search or paste a link <span className="ui-req">*</span></span>
        <LinkInput logo={info?.ok ? <ProviderLogo url={info.url} size={18} /> : <IconLink size={16} />} bad={Boolean(info && !info.ok)} data-autofocus=""
          value={url} placeholder="Find recent cards or paste a new link"
          onChange={(e) => { setUrl(e.target.value); setPicked(null); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (info?.ok) insert(); else if (shown[0]) pick(shown[0]); } }} />
        {info && !info.ok && <span className="ui-error">{info.error}</span>}
        {info?.ok && (
          <small>
            {picked ? "Link to a Rohtrello card" : info.provider === "youtube" ? (info.kind === "short" ? "YouTube Short" : "YouTube video") : info.provider === "frameio" ? "Frame.io video" : `Link to ${info.host.replace(/^www\./, "")}`}
            {info.provider !== "other" && !text.trim() && " · the title is filled in for you"}
          </small>
        )}
      </label>
      <label className="ui-field">
        <span>Display text (optional)</span>
        <input className="ui-input" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="Give this link a title or description"
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); insert(); } }} />
      </label>

      {!looksLikeLink && (
        <div className="bd-rows" role="group" aria-label={needle ? "Matching cards" : "Recently viewed cards"}>
          <p className="ui-row-label">{needle ? "Matching cards" : "Recently viewed"}</p>
          {shown.map((c) => (
            <Row key={c.id} icon={<IconSlate size={18} />} note={`${c.where} · Viewed ${relTime(new Date(c.at).toISOString())}`} title={`${c.code} ${c.title}`} onClick={() => pick(c)}>{c.code} {c.title}</Row>
          ))}
          {shown.length === 0 && <p className="ui-help cd-rows-none">{needle ? "No recently viewed card matches." : "Cards you open show up here, so you can link them in one click."}</p>}
        </div>
      )}

      <div className="cd-pop-foot">
        <Button size="md" onClick={onDone}>Cancel</Button>
        <Button size="md" kind="primary" loading={pending} disabled={!info?.ok} onClick={insert}>Insert</Button>
      </div>
    </div>
  );
}

export function Attachments({ cardId, code, links, scripts, editable, notify, coverImg = null, uploads = [] }: {
  cardId: string; code: string; links: CardLink[]; scripts: ScriptVersion[]; editable: boolean; notify: Notify;
  coverImg?: string | null; // YouTube preview cover, shown only while no thumbnail is uploaded for the chosen slot
  uploads?: StoredFile[]; // files uploaded to the card (Phase 5)
}) {
  const { pending, run } = useRun(notify);
  const [allLinks, setAllLinks] = useState(false);
  const [allFiles, setAllFiles] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editUrl, setEditUrl] = useState("");
  const [editText, setEditText] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);
  const [reading, setReading] = useState<ScriptVersion | null>(null);
  const [readerOpen, setReaderOpen] = useState(false);
  const read = (v: ScriptVersion) => { setReading(v); setReaderOpen(true); };
  const [dropping, setDropping] = useState(false);
  const current = scripts[0];

  const addFiles = (list: FileList | null) => attachFiles(cardId, list, notify, run);
  const copy = async (text: string, okText: string) => { try { await navigator.clipboard.writeText(text); notify("ok", okText); } catch { notify("bad", "Could not copy."); } };

  function download(v: ScriptVersion) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([v.body], { type: "text/plain;charset=utf-8" }));
    a.download = v.fileName || `${code}-script.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const shownLinks = allLinks ? links : links.slice(0, SHOW_FIRST);
  const shownFiles = allFiles ? scripts : scripts.slice(0, SHOW_FIRST);
  const shownUploads = allFiles ? uploads : uploads.slice(0, SHOW_FIRST);
  const fileCount = scripts.length + uploads.length;

  return (
    <Section icon={<IconPaperclip size={18} />} title="Attachments" id="sec-attachments"
      end={editable && (
        <Popover title="Attach" size="lg" align="end" trigger={<Button size="sm" icon={<IconPlus size={16} />}>Add</Button>}>
          <WithPopup>{(popup) => <AttachForm cardId={cardId} notify={notify} onDone={popup.close} />}</WithPopup>
        </Popover>
      )}
      onDragOver={(e) => { if (editable && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDropping(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropping(false); }}
      onDrop={(e) => { if (!editable) return; e.preventDefault(); setDropping(false); void addFiles(e.dataTransfer.files); }}
    >
      {links.length === 0 && scripts.length === 0 && uploads.length === 0 && !coverImg && (
        <p className="ui-help">Nothing attached yet. Paste YouTube, Frame.io or any link, or drop files here (a .txt file becomes the script). Videos stay on Frame.io: paste their link.</p>
      )}

      {links.length > 0 && (
        <div className="cd-group">
          <h4>Links</h4>
          <ul className="cd-rows">
            {shownLinks.map((l) => editing === l.id ? (
              <li key={l.id} className="cd-row-edit">
                <label className="ui-field"><span>Link</span>
                  <input className="ui-input" value={editUrl} onChange={(e) => setEditUrl(e.target.value)} spellCheck={false} autoFocus />
                </label>
                <label className="ui-field"><span>Display text (empty: look the title up)</span>
                  <input className="ui-input" value={editText} maxLength={300} onChange={(e) => setEditText(e.target.value)} />
                </label>
                <div className="cd-acts">
                  <Button size="sm" onClick={() => setEditing(null)}>Cancel</Button>
                  <Button size="sm" kind="primary" loading={pending} onClick={() => run(() => updateCardLink(l.id, editUrl, editText), "Saved.", () => setEditing(null))}>Save</Button>
                </div>
              </li>
            ) : (
              <CardRow key={l.id} tile={<span className="cd-tile" data-logo=""><ProviderLogo url={l.url} /></span>} name={l.title || hostOf(l.url)} href={l.url}
                meta={`${l.kind === "short" ? "Short · " : ""}${PROVIDER_NAME[providerOf(l.url)] === "Link" ? hostOf(l.url) : PROVIDER_NAME[providerOf(l.url)]} · added ${fmtAgo(l.createdAt)}`}
                acts={<>
                  <OpenLink outlined label="Open" name={`Open ${l.title || "link"}`} href={l.url} target="_blank" rel="noopener noreferrer" icon={<IconExternal size={16} />} />
                  <RowMenu label={`Actions for ${l.title || "link"}`} items={[
                    ...(editable ? [{ label: "Edit", onSelect: () => { setEditing(l.id); setEditUrl(l.url); setEditText(l.title); } }] : []),
                    { label: "Copy link", onSelect: () => void copy(l.url, "Link copied.") },
                    ...(editable ? [{ label: "Remove", danger: true, onSelect: () => setConfirm(l.id) }] : []),
                  ]} />
                </>}>
                {confirm === l.id && (
                  <Ask yes="Remove" busy={pending} onNo={() => setConfirm(null)} onYes={() => { setConfirm(null); run(() => deleteCardLink(l.id), "Link removed."); }}>Remove this link from the card?</Ask>
                )}
              </CardRow>
            ))}
          </ul>
          {links.length > SHOW_FIRST && (
            <Button size="sm" kind="quiet" onClick={() => setAllLinks((v) => !v)}>
              {allLinks ? "Show fewer links" : `Show ${links.length - SHOW_FIRST} more link${links.length - SHOW_FIRST === 1 ? "" : "s"}`}
            </Button>
          )}
        </div>
      )}

      {(fileCount > 0 || coverImg) && (
        <div className="cd-group">
          <h4>Files</h4>
          <ul className="cd-rows">
            {shownUploads.map((f) => <UploadedFileRow key={f.id} file={f} editable={editable} notify={notify} />)}
            {coverImg && (
              // The cover picture shown as an image file, like Trello. Until the chosen thumbnail is uploaded it is
              // the YouTube thumbnail of the card's own video, so it is labelled as a preview.
              <CardRow
                // eslint-disable-next-line @next/next/no-img-element
                tile={<a className="cd-tile" href={coverImg} target="_blank" rel="noopener noreferrer" aria-label="Open the cover image"><img src={coverImg} alt="" loading="lazy" referrerPolicy="no-referrer" /></a>}
                name="Cover image (preview)" href={coverImg}
                meta={<><span className="ui-tag" data-tone="ok">Cover</span>From the card&apos;s YouTube video until the chosen thumbnail is uploaded</>}
                acts={<OpenLink outlined label="Open" name="Open the cover image" href={coverImg} target="_blank" rel="noopener noreferrer" icon={<IconExternal size={16} />} />} />
            )}
            {shownFiles.map((v) => {
              const isCurrent = v.id === current?.id;
              const name = v.fileName || "Script (pasted)";
              return (
                <CardRow key={v.id} tile={<button type="button" className="cd-tile" onClick={() => read(v)} aria-label={`Read ${name}`}>TXT</button>} name={name} onOpen={() => read(v)}
                  meta={<><span className="ui-tag" data-tone={isCurrent ? "ok" : undefined}>{isCurrent ? "Current script" : "Old version"}</span>{scriptStats(v.body).words.toLocaleString("en-IN")} words · {v.by} · {fmtAgo(v.createdAt)}</>}
                  acts={<>
                    <IconButton outlined label="Open" aria-description={name} icon={<IconExternal size={16} />} onClick={() => read(v)} />
                    <RowMenu label={`Actions for ${name}`} items={[
                      { label: "Read", onSelect: () => read(v) },
                      { label: "Download", onSelect: () => download(v) },
                      ...(!isCurrent && editable ? [{ label: "Make current", onSelect: () => run(() => restoreScriptVersion(v.id), "That version is the current script again.") }] : []),
                      ...(editable ? [{ label: "Remove", danger: true, onSelect: () => setConfirm(v.id) }] : []),
                    ]} />
                  </>}>
                  {confirm === v.id && (
                    <Ask yes="Remove" busy={pending} onNo={() => setConfirm(null)} onYes={() => { setConfirm(null); run(() => deleteScriptVersion(v.id), "File removed."); }}>
                      Remove this file?{isCurrent && scripts.length > 1 ? " The next newest becomes the current script." : ""}
                    </Ask>
                  )}
                </CardRow>
              );
            })}
          </ul>
          {(scripts.length > SHOW_FIRST || uploads.length > SHOW_FIRST) && (
            <Button size="sm" kind="quiet" onClick={() => setAllFiles((v) => !v)}>{allFiles ? "Show fewer files" : `Show all ${fileCount} files`}</Button>
          )}
        </div>
      )}

      {dropping && <div className="cd-drop-here">Drop to attach</div>}

      <Dialog open={readerOpen} onClose={() => setReaderOpen(false)} size="xl" className="cd-reader"
        title={reading?.fileName || "Script"}
        description={reading && <><span className="ui-tag" data-tone={reading.id === current?.id ? "ok" : undefined}>{reading.id === current?.id ? "Current script" : "Old version"}</span>{code} · {scriptStats(reading.body).words.toLocaleString("en-IN")} words · about {scriptStats(reading.body).minutes} min read aloud · {fmtDateTime(reading.createdAt)}</>}
        footer={reading && (
          <>
            <Button icon={<IconCopy size={16} />} onClick={() => void copy(reading.body, "Script copied.")}>Copy</Button>
            <Button icon={<IconDownload size={16} />} onClick={() => download(reading)}>Download</Button>
          </>
        )}>
        <div className="cd-reader-page">{reading?.body}</div>
      </Dialog>
    </Section>
  );
}

// ================================================================ Checklists
export function Checklists({ checklists, people, editable, notify }: {
  checklists: Checklist[]; people: Person[]; editable: boolean; notify: Notify;
}) {
  return (
    <div id="sec-checklists" className="cd-stack">
      {checklists.map((cl) => <ChecklistBlock key={cl.id} list={cl} people={people} editable={editable} notify={notify} />)}
    </div>
  );
}

export function ChecklistForm({ cardId, onDone, notify }: { cardId: string; onDone: () => void; notify: Notify }) {
  const { pending, run } = useRun(notify);
  const [name, setName] = useState("Checklist");
  const add = () => run(() => addChecklist(cardId, name), "Checklist added.", () => {
    onDone();
    setTimeout(() => document.getElementById("sec-checklists")?.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
  });
  return (
    <div className="bd-form">
      <label className="ui-field">
        <span>Title</span>
        <input className="ui-input" value={name} maxLength={120} data-autofocus="" onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && name.trim()) add(); }} />
      </label>
      <Button kind="primary" size="md" full loading={pending} disabled={!name.trim()} onClick={add}>Add</Button>
    </div>
  );
}

function ChecklistBlock({ list, people, editable, notify }: { list: Checklist; people: Person[]; editable: boolean; notify: Notify }) {
  const { pending, run, router, start } = useRun(notify);
  const [items, setItems] = useState(list.items);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => setItems(list.items), [list.items]);

  const sorted = useMemo(() => [...items].sort((a, b) => a.position - b.position), [items]);
  const shown = list.hideChecked ? sorted.filter((i) => !i.done) : sorted;
  const shownById = new Map(shown.map((i) => [i.id, i]));
  const sort = useDragSort(shown.map((i) => i.id), (id, _from, to) => moveTo(id, to));
  const done = items.filter((i) => i.done).length;
  const pct = items.length ? Math.round((done / items.length) * 100) : 0;
  const add = () => { if (text.trim()) run(() => addChecklistItem(list.id, text), undefined, () => setText("")); };

  function moveTo(id: string, targetIndex: number) {
    const others = sorted.filter((i) => i.id !== id);
    const before = others[targetIndex - 1]?.position;
    const after = others[targetIndex]?.position;
    const pos = before === undefined && after === undefined ? 1024 : before === undefined ? after! / 2 : after === undefined ? before + 1024 : (before + after) / 2;
    setItems(items.map((i) => (i.id === id ? { ...i, position: pos } : i)));
    run(() => updateChecklistItem(id, { position: pos }));
  }

  return (
    <Section icon={<IconCheckBox size={18} />} title={list.title}
      end={editable && (
        <>
          {done > 0 && (
            <Button size="sm" onClick={() => run(() => updateChecklist(list.id, { hide_checked: !list.hideChecked }))}>
              {list.hideChecked ? `Show checked items (${done})` : "Hide checked items"}
            </Button>
          )}
          <Button size="sm" onClick={() => setRenaming(true)}>Rename</Button>
          <Button size="sm" onClick={() => setConfirmDelete(true)}>Delete</Button>
        </>
      )}>
      {confirmDelete && (
        <Ask yes="Delete checklist" busy={pending} onNo={() => setConfirmDelete(false)} onYes={() => run(() => deleteChecklist(list.id), "Checklist deleted.")}>
          Delete “{list.title}”{items.length ? ` and its ${items.length} item${items.length === 1 ? "" : "s"}` : ""}?
        </Ask>
      )}
      {renaming && (
        <input className="ui-input" defaultValue={list.title} maxLength={120} autoFocus aria-label="Checklist title"
          onKeyDown={(e) => { if (e.key === "Enter") { const v = e.currentTarget.value; run(() => updateChecklist(list.id, { title: v }), undefined, () => setRenaming(false)); } if (e.key === "Escape") setRenaming(false); }}
          onBlur={(e) => { const v = e.currentTarget.value; if (v.trim() && v !== list.title) run(() => updateChecklist(list.id, { title: v })); setRenaming(false); }} />
      )}
      <div className="cd-progress" aria-label={`${pct}% done`}>
        <span>{pct}%</span>
        <span className="bd-meter" data-tone={pct === 100 ? "done" : undefined}><i style={{ width: `${pct}%` }} /></span>
      </div>
      {shown.length > 0 && (
        <ul className="cd-items" {...sort.listProps}>
          {sort.order.map((id) => shownById.get(id)).filter((it): it is ChecklistItem => !!it).map((it) => (
            <ChecklistRow
              key={it.id}
              item={it}
              people={people}
              editable={editable}
              dragging={sort.dragId === it.id}
              sortProps={sort.itemProps(it.id)}
              onMove={(dir) => moveTo(it.id, Math.max(0, Math.min(sorted.length - 1, sorted.findIndex((x) => x.id === it.id) + dir)))}
              onToggle={() => { setItems(items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x))); run(() => updateChecklistItem(it.id, { done: !it.done })); }}
              onText={(v) => run(() => updateChecklistItem(it.id, { text: v }))}
              onDue={(iso) => run(() => updateChecklistItem(it.id, { due_at: iso }), iso ? "Date set." : "Date removed.")}
              onAssign={(uid) => run(() => updateChecklistItem(it.id, { assignee_id: uid }), uid ? "Assigned." : "Unassigned.")}
              onDelete={() => start(async () => {
                setItems(items.filter((x) => x.id !== it.id));
                const r = await deleteChecklistItem(it.id);
                if (!r.ok) { notify("bad", r.error); router.refresh(); return; }
                notify("ok", "Item deleted.", () => start(async () => { await restoreChecklistItem(r.item); }));
              })}
              onConvert={() => start(async () => {
                const r = await convertItemToCard(it.id);
                if (!r.ok) return notify("bad", r.error);
                setItems(items.filter((x) => x.id !== it.id));
                notify("ok", `Converted to ${r.code}-${String(r.number).padStart(3, "0")}.`, () => start(async () => {
                  await setCardArchived(r.cardId, true);
                  await restoreChecklistItem(r.item);
                }));
              })}
            />
          ))}
        </ul>
      )}
      {list.hideChecked && done > 0 && <p className="ui-help">{done} checked item{done === 1 ? "" : "s"} hidden.</p>}
      {editable && (adding ? (
        <div className="cd-form">
          <textarea className="ui-input" rows={2} maxLength={500} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Add an item" aria-label="New item"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); add(); }
              if (e.key === "Escape") setAdding(false);
            }} />
          <div className="cd-acts">
            <Button size="sm" onClick={() => setAdding(false)}>Close</Button>
            <Button size="sm" kind="primary" disabled={pending || !text.trim()} onClick={add}>Add</Button>
          </div>
        </div>
      ) : (
        <div><Button size="sm" icon={<IconPlus size={16} />} onClick={() => setAdding(true)}>Add an item</Button></div>
      ))}
    </Section>
  );
}

function ChecklistRow({
  item, people, editable, dragging, sortProps, onMove, onToggle, onText, onDue, onAssign, onDelete, onConvert,
}: {
  item: ChecklistItem; people: Person[]; editable: boolean; dragging: boolean;
  sortProps: ReturnType<ReturnType<typeof useDragSort>["itemProps"]>; onMove: (dir: -1 | 1) => void;
  onToggle: () => void; onText: (v: string) => void; onDue: (iso: string | null) => void; onAssign: (uid: string | null) => void;
  onDelete: () => void; onConvert: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const assignee = people.find((p) => p.id === item.assignee);
  return (
    <li
      className="cd-item"
      data-done={item.done || undefined}
      data-dragging={dragging || undefined}
      draggable={editable && !editing}
      {...sortProps}
      onKeyDown={(e) => {
        if (!editable || !e.altKey || !e.currentTarget.contains(e.target as Node)) return; // not from its popups
        if (e.key === "ArrowUp") { e.preventDefault(); onMove(-1); }
        if (e.key === "ArrowDown") { e.preventDefault(); onMove(1); }
      }}
    >
      <input type="checkbox" className="cd-item-check" checked={item.done} disabled={!editable} onChange={onToggle} aria-label={`Done: ${item.text}`} />
      {editing ? (
        <textarea className="ui-input" rows={2} defaultValue={item.text} maxLength={500} autoFocus aria-label="Item text"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); const v = e.currentTarget.value.trim(); if (v && v !== item.text) onText(v); setEditing(false); }
            if (e.key === "Escape") { e.stopPropagation(); setEditing(false); }
          }}
          onBlur={(e) => { const v = e.currentTarget.value.trim(); if (v && v !== item.text) onText(v); setEditing(false); }} />
      ) : (
        <button type="button" className="cd-item-text" onClick={() => editable && setEditing(true)} title={editable ? "Click to edit; Alt + arrow keys to reorder" : undefined}>
          {item.text}
        </button>
      )}
      {item.due && <span className="bd-chip" data-tone={item.done ? "done" : dueState(item.due, false)}><IconClock size={12} /> {dueShort(item.due)}</span>}
      {assignee && <Avatar name={assignee.name} size={24} />}
      {editable && (
        <span className="cd-item-acts">
          <Popover title="Due date" align="end" trigger={<IconButton label="Date" icon={<IconClock size={16} />} />}>
            <WithPopup>{(popup) => <DateCalendar value={item.due} onSave={(iso) => { onDue(iso); popup.close(); }} onRemove={() => { onDue(null); popup.close(); }} />}</WithPopup>
          </Popover>
          <Popover title="Assign" align="end" trigger={<IconButton label="Assign" icon={<IconPeople size={16} />} />}>
            <AssignList people={people} assignee={item.assignee} onAssign={onAssign} />
          </Popover>
          <Menu label={`Actions for ${item.text}`} width={200} align="end" trigger={<IconButton label="Item actions" icon={<IconMore size={16} />} />}>
            <MenuItem onSelect={onConvert}>Convert to card</MenuItem>
            <MenuItem danger onSelect={onDelete}>Delete</MenuItem>
          </Menu>
        </span>
      )}
    </li>
  );
}

/** Same look as the card's Members popup: search, then "Assigned" and "Board members". One person per item. */
function AssignList({ people, assignee, onAssign }: { people: Person[]; assignee: string | null; onAssign: (uid: string | null) => void }) {
  const popup = usePopup();
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const match = people.filter((p) => p.name.toLowerCase().includes(needle));
  const groups = [
    { name: "Assigned", list: match.filter((p) => p.id === assignee) },
    { name: "Board members", list: match.filter((p) => p.id !== assignee) },
  ];
  return (
    <div className="bd-form">
      <input className="ui-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search members" aria-label="Search board members" />
      {people.length === 0 && <p className="ui-help">Nobody is on this board yet.</p>}
      {people.length > 0 && match.length === 0 && <p className="ui-help">Nobody matches.</p>}
      {groups.map((g) => g.list.length > 0 && (
        <div key={g.name} className="bd-rows" role="group" aria-label={g.name}>
          <p className="ui-row-label">{g.name}</p>
          {g.list.map((p) => {
            const on = p.id === assignee;
            return (
              <Row key={p.id} media={<Avatar name={p.name} />} checked={on} title={on ? `Unassign ${p.name}` : `Assign ${p.name}`}
                onClick={() => { onAssign(on ? null : p.id); popup.close(); }}>{p.name}</Row>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ================================================================ card ⋯ menu
export function CardMenu({ cardId, boardId, code, number, title, joined, template, canEdit, canManage, notify, onGone }: {
  cardId: string; boardId: string; code: string; number: number; title: string; joined: boolean; template: boolean; canEdit: boolean; canManage: boolean;
  notify: Notify;
  /** The card was archived or deleted: close the window. */
  onGone: () => void;
}) {
  const { run, start } = useRun(notify);
  const ok = (text: string) => notify("ok", text);
  const bad = (text: string) => notify("bad", text);
  const copy = async (text: string, okText: string, badText: string) => { try { await navigator.clipboard.writeText(text); ok(okText); } catch { bad(badText); } };
  return (
    <Menu label="Card actions" width={300} align="end" trigger={<IconButton size="md" outlined label="Card actions" icon={<IconMore size={18} />} />}
      steps={{
        move: { title: "Move card", content: <WithPopup>{(popup) => <MovePicker cardId={cardId} boardId={boardId} onDone={(t) => { ok(t); popup.close(); }} onFail={bad} />}</WithPopup> },
        copy: { title: "Copy card", content: <WithPopup>{(popup) => <CopyPicker cardId={cardId} boardId={boardId} title={title} onDone={(t) => { ok(t); popup.close(); }} onFail={bad} />}</WithPopup> },
        delete: {
          title: "Delete card", bare: true,
          content: <WithPopup>{(popup) => <DeleteCardConfirm cardId={cardId} code={`${code}-${String(number).padStart(3, "0")}`} onDeleted={() => { popup.close(); onGone(); }} onCancel={popup.back} onError={bad} />}</WithPopup>,
        },
      }}>
      {canEdit && (
        <>
          <MenuLabel>Card</MenuLabel>
          <MenuItem icon={<IconPeople size={18} />} onSelect={() => run(() => joinCard(cardId, !joined), joined ? "You left the card." : "You joined the card.")}>{joined ? "Leave" : "Join"}</MenuItem>
          <MenuItem icon={<IconMove size={18} />} step="move">Move</MenuItem>
          <MenuItem icon={<IconCopy size={18} />} step="copy">Copy</MenuItem>
          <MenuItem icon={<IconCheckBox size={18} />} onSelect={() => run(() => setCardTemplate(cardId, !template), template ? "No longer a template." : "This card is now a template: copy it to start new cards.")}>
            {template ? "Stop using as template" : "Make template"}
          </MenuItem>
          <MenuLine />
        </>
      )}
      <MenuLabel>Download, share and remove</MenuLabel>
      <MenuItem icon={<IconZip size={18} />} onSelect={() => start(() => downloadCardZip(cardId, notify))}>Download card (ZIP)</MenuItem>
      <MenuItem icon={<IconShare size={18} />} onSelect={() => void copy(`${window.location.origin}/b/${code}?card=${number}`, "Card link copied. Only people on this board can open it.", "Could not copy the link.")}>Share (copy link)</MenuItem>
      {canManage && <MenuItem icon={<IconCopy size={18} />} onSelect={() => void copy(cardId, `Card ID copied: ${cardId}`, "Could not copy.")}>Copy card ID (for n8n)</MenuItem>}
      {canEdit && (
        <MenuItem icon={<IconArchive size={18} />} onSelect={() => start(async () => {
          const r = await setCardArchived(cardId, true);
          if (!r.ok) return bad(r.error);
          onGone();
        })}>Archive</MenuItem>
      )}
      {canManage && <MenuItem icon={<IconTrash size={18} />} danger step="delete">Delete for good</MenuItem>}
    </Menu>
  );
}
