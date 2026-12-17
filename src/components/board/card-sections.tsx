"use client";

// Phase 4.6 card sections, used inside the opened card (card-panel.tsx):
//   Attachments   links (YouTube, Frame.io, any site) and files (.txt scripts as
//                 text; every other file uploaded to R2), detected automatically
//   Checklists    items with due date, assignee and a menu (Convert to card, Delete)
//   CardMenu      the ⋯ in the card header: Join, Move, Copy, Make template, Share, Archive
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { setCardArchived } from "@/app/(app)/b/actions";
import {
  addAttachmentLink, addChecklist, addChecklistItem, convertItemToCard, deleteCardLink, deleteChecklist, deleteChecklistItem, deleteScriptVersion,
  joinCard, restoreChecklistItem, restoreScriptVersion, saveScriptVersion, setCardTemplate, updateCardLink, updateChecklist,
  updateChecklistItem,
} from "@/app/(app)/b/phase46-actions";
import { Avatar } from "@/components/brand";
import {
  IconArchive, IconCheck, IconCheckBox, IconClock, IconClose, IconCopy, IconDownload, IconLink,
  IconExternal, IconTrash, IconMore, IconMove, IconPaperclip, IconPeople, IconShare, IconSlate, IconZip,
} from "@/components/icons";
import { zipCheck } from "@/app/(app)/b/export-actions";
import { relTime } from "@/lib/activity";
import { readRecentCards, type RecentCard } from "@/lib/recent-cards";
import { DeleteCardConfirm } from "./delete-card";
import { scriptStats } from "@/lib/card-rules";
import { detectLink, PROVIDER_NAME, providerOf } from "@/lib/link-kind";
import { dueShort, dueState } from "@/lib/due";
import { DateCalendar } from "@/components/ui/date-calendar";
import { Popover } from "@/components/ui/popover";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { useDragSort } from "@/lib/use-drag-sort";
import { checkUpload, isVideoFile, videoRefusal, type StoredFile } from "@/lib/file-rules";
import { UploadedFileRow, uploadToCard } from "./card-files";

export type CardLink = { id: string; kind: "video" | "short" | "link"; title: string; url: string; createdAt: string };
export type ScriptVersion = { id: string; body: string; source: "paste" | "upload"; fileName: string; createdAt: string; by: string };
export type ChecklistItem = { id: string; text: string; done: boolean; position: number; due: string | null; assignee: string | null };
export type Checklist = { id: string; title: string; hideChecked: boolean; items: ChecklistItem[] };
type Person = { id: string; name: string };
export type Notify = (kind: "ok" | "bad", text: string, undo?: () => void) => void;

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

function Head({ icon, title, note, children }: { icon: React.ReactNode; title: string; note?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="bay-head">
      <span className="bay-icon">{icon}</span>
      <h3>{title}</h3>
      {note && <span className="bay-note">{note}</span>}
      {children}
    </header>
  );
}

/** A small menu that opens under its ⋯ button and closes on outside click or Esc. */
function MiniMenu({ label, children }: { label: string; children: (close: () => void) => React.ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  return (
    <>
      <button type="button" className="icon-btn mm-btn" aria-label={label} aria-expanded={Boolean(el)} onClick={(e) => setEl(el ? null : e.currentTarget)}><IconMore size={16} /></button>
      {el && (
        <Popover anchor={el} onClose={() => setEl(null)} width={210} align="end">
          <div className="mm-list" role="menu">{children(() => setEl(null))}</div>
        </Popover>
      )}
    </>
  );
}

// ================================================================ Attachments
// One section, like Trello: links (any site) and files. The type is detected
// automatically. YouTube and Frame.io links show their logo and real title.
// Files: .txt scripts are stored as text (the newest is the current script,
// 3 older ones are kept). Every other file (images, audio, PDFs, documents)
// is uploaded to file storage (Phase 5, R2). Videos stay on Frame.io.

const SHOW_FIRST = 4;

export function ProviderLogo({ url, size = 22 }: { url: string; size?: number }) {
  const p = providerOf(url);
  if (p === "youtube") {
    return (
      <svg className="plogo" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="YouTube">
        <rect x="1.5" y="5" width="21" height="14" rx="4.2" fill="#FF0000" />
        <path d="M10 9.1v5.8l5-2.9-5-2.9Z" fill="#fff" />
      </svg>
    );
  }
  if (p === "frameio") {
    return (
      <svg className="plogo" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="Frame.io">
        <g fill="#6A5CFF">
          <rect x="4" y="4.5" width="3" height="15" rx="1.5" />
          <rect x="9.5" y="7" width="3" height="10" rx="1.5" />
          <rect x="15" y="9.25" width="3" height="5.5" rx="1.5" />
        </g>
      </svg>
    );
  }
  return <span className="plogo plogo-link" aria-hidden="true"><IconLink size={Math.round(size * 0.7)} /></span>;
}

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

export function AttachPopover({ cardId, anchor, onClose, notify }: { cardId: string; anchor: HTMLElement; onClose: () => void; notify: Notify }) {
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
  const insert = () => { if (info?.ok) run(() => addAttachmentLink(cardId, url, text), "Attached.", onClose); };
  const pick = (c: RecentCard) => {
    setPicked(c.id);
    setUrl(`${window.location.origin}${c.href}`);
    setText(`${c.code} ${c.title}`.slice(0, 300));
  };
  return (
    <Popover anchor={anchor} onClose={onClose} title="Attach" width={380} align="start" tall className="ap-pop">
      <div className="ap">
        <p className="ap-label">Attach a file from your computer</p>
        <p className="ap-help">You can also drag and drop files onto the Attachments section to upload them.</p>
        <label className="btn btn-light btn-sm ap-file">
          Choose a file
          <input type="file" hidden multiple
            onChange={(e) => { const files = e.target.files; void attachFiles(cardId, files, notify, run); onClose(); }} />
        </label>
        <p className="ap-help">A .txt file becomes the card&apos;s script. Images, audio, PDFs and other files up to 250 MB are stored with the card. Videos stay on Frame.io: paste their link below.</p>
        <hr className="ap-sep" />
        <label className="ap-label" htmlFor="ap-url">Search or paste a link <span className="req">*</span></label>
        <div className={`ap-input${info && !info.ok ? " is-bad" : ""}`}>
          {info?.ok ? <ProviderLogo url={info.url} size={18} /> : <IconLink size={16} />}
          <input id="ap-url" autoFocus value={url} placeholder="Find recent cards or paste a new link" inputMode="url" spellCheck={false}
            onChange={(e) => { setUrl(e.target.value); setPicked(null); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (info?.ok) insert(); else if (shown[0]) pick(shown[0]); } }} />
        </div>
        {info && !info.ok && <p className="field-msg">{info.error}</p>}
        {info?.ok && (
          <p className="ap-detect">
            {picked ? "Link to a Rohtrello card" : info.provider === "youtube" ? (info.kind === "short" ? "YouTube Short" : "YouTube video") : info.provider === "frameio" ? "Frame.io video" : `Link to ${info.host.replace(/^www\./, "")}`}
            {info.provider !== "other" && !text.trim() && " · the title is filled in for you"}
          </p>
        )}
        <label className="ap-label" htmlFor="ap-text">Display text (optional)</label>
        <input id="ap-text" className="pk-search" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="Text to display"
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); insert(); } }} />
        <p className="ap-help">Give this link a title or description.</p>

        {!looksLikeLink && (
          <>
            <p className="ap-label ap-recent-head">{needle ? "Matching cards" : "Recently viewed"}</p>
            {shown.length === 0 ? (
              <p className="ap-help">{needle ? "No recently viewed card matches." : "Cards you open show up here, so you can link them in one click."}</p>
            ) : (
              <ul className="ap-recent" role="listbox" aria-label="Recently viewed cards">
                {shown.map((c) => (
                  <li key={c.id}>
                    <button type="button" role="option" aria-selected={picked === c.id} className={picked === c.id ? "is-on" : ""} onClick={() => pick(c)}>
                      <IconSlate size={16} />
                      <span className="ap-recent-text">
                        <b>{c.code} {c.title}</b>
                        <small>{c.where} · Viewed {relTime(new Date(c.at).toISOString())}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        <div className="ap-foot">
          <button type="button" className="btn btn-light btn-sm" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary btn-sm" disabled={pending || !info?.ok} onClick={insert}>{pending ? "Adding…" : "Insert"}</button>
        </div>
      </div>
    </Popover>
  );
}

export function Attachments({ cardId, code, links, scripts, editable, notify, coverImg = null, uploads = [] }: {
  cardId: string; code: string; links: CardLink[]; scripts: ScriptVersion[]; editable: boolean; notify: Notify;
  coverImg?: string | null; // YouTube preview cover, shown only while no thumbnail is uploaded for the chosen slot
  uploads?: StoredFile[]; // files uploaded to the card (Phase 5)
}) {
  const { pending, run } = useRun(notify);
  const [addEl, setAddEl] = useState<HTMLElement | null>(null);
  const [allLinks, setAllLinks] = useState(false);
  const [allFiles, setAllFiles] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editUrl, setEditUrl] = useState("");
  const [editText, setEditText] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);
  const [reading, setReading] = useState<ScriptVersion | null>(null);
  const [dropping, setDropping] = useState(false);
  const current = scripts[0];
  useEffect(() => {
    if (!reading) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setReading(null); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [reading]);

  const addFiles = (list: FileList | null) => attachFiles(cardId, list, notify, run);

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
    <section
      className={`bay attachments${dropping ? " is-drop" : ""}`}
      id="sec-attachments"
      onDragOver={(e) => { if (editable && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDropping(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropping(false); }}
      onDrop={(e) => { if (!editable) return; e.preventDefault(); setDropping(false); void addFiles(e.dataTransfer.files); }}
    >
      <Head icon={<IconPaperclip size={18} />} title="Attachments">
        {editable && (
          <>
            <button type="button" className="btn btn-light btn-sm bay-add" aria-expanded={Boolean(addEl)} onClick={(e) => setAddEl(addEl ? null : e.currentTarget)}>Add</button>
            {addEl && <AttachPopover cardId={cardId} anchor={addEl} notify={notify} onClose={() => setAddEl(null)} />}
          </>
        )}
      </Head>

      {links.length === 0 && scripts.length === 0 && uploads.length === 0 && !coverImg && (
        <p className="att-empty">Nothing attached yet. Paste YouTube, Frame.io or any link, or drop files here (a .txt file becomes the script). Videos stay on Frame.io: paste their link.</p>
      )}

      {links.length > 0 && (
        <div className="att-group">
          <p className="att-title">Links</p>
          <ul className="att-list att-links">
            {shownLinks.map((l) => (
              <li key={l.id} className="att-row">
                {editing === l.id ? (
                  <div className="att-edit">
                    <input className="pk-search" value={editUrl} onChange={(e) => setEditUrl(e.target.value)} aria-label="Link" placeholder="Link" spellCheck={false} />
                    <input className="pk-search" value={editText} maxLength={300} onChange={(e) => setEditText(e.target.value)} aria-label="Display text" placeholder="Display text (empty: look the title up)" />
                    <div className="bay-actions">
                      <button type="button" className="btn btn-dark btn-sm" disabled={pending}
                        onClick={() => run(() => updateCardLink(l.id, editUrl, editText), "Saved.", () => setEditing(null))}>Save</button>
                      <button type="button" className="btn-text btn-text-plain" onClick={() => setEditing(null)}>Cancel</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <ProviderLogo url={l.url} />
                    <span className="att-text">
                      <a href={l.url} target="_blank" rel="noopener noreferrer" title={l.url}>{l.title || hostOf(l.url)}</a>
                      <small>{l.kind === "short" ? "Short · " : ""}{PROVIDER_NAME[providerOf(l.url)] === "Link" ? hostOf(l.url) : PROVIDER_NAME[providerOf(l.url)]} · added {fmtAgo(l.createdAt)}</small>
                    </span>
                    <MiniMenu label={`Actions for ${l.title || "link"}`}>
                      {(close) => (
                        <>
                          {editable && <button type="button" role="menuitem" onClick={() => { close(); setEditing(l.id); setEditUrl(l.url); setEditText(l.title); }}>Edit</button>}
                          <button type="button" role="menuitem" onClick={async () => { close(); try { await navigator.clipboard.writeText(l.url); notify("ok", "Link copied."); } catch { notify("bad", "Could not copy."); } }}>Copy link</button>
                          {editable && <button type="button" role="menuitem" className="is-danger" onClick={() => { close(); setConfirm(l.id); }}>Remove</button>}
                        </>
                      )}
                    </MiniMenu>
                  </>
                )}
                {confirm === l.id && (
                  <div className="att-confirm">
                    <span>Remove this link from the card?</span>
                    <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={() => { setConfirm(null); run(() => deleteCardLink(l.id), "Link removed."); }}>Remove</button>
                    <button type="button" className="btn-text btn-text-plain" onClick={() => setConfirm(null)}>Cancel</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {links.length > SHOW_FIRST && (
            <button type="button" className="btn btn-light btn-sm att-more" onClick={() => setAllLinks((v) => !v)}>
              {allLinks ? "Show fewer links" : `Show ${links.length - SHOW_FIRST} more link${links.length - SHOW_FIRST === 1 ? "" : "s"}`}
            </button>
          )}
        </div>
      )}

      {(fileCount > 0 || coverImg) && (
        <div className="att-group">
          <p className="att-title">Files</p>
          <ul className="att-list">
            {shownUploads.map((f) => (
              <UploadedFileRow key={f.id} file={f} editable={editable} notify={notify}
                menu={(items) => (
                  <MiniMenu label={`Actions for ${f.name}`}>
                    {(close) => items.map((it) => (
                      <button key={it.label} type="button" role="menuitem" className={it.danger ? "is-danger" : undefined} onClick={() => { close(); it.onClick(); }}>{it.label}</button>
                    ))}
                  </MiniMenu>
                )} />
            ))}
            {coverImg && (
              // The cover picture shown as an image file, like Trello. Until the chosen thumbnail is uploaded it is
              // the YouTube thumbnail of the card's own video, so it is labelled as a preview.
              <li className="att-row att-img-row">
                <a className="att-thumb" href={coverImg} target="_blank" rel="noopener noreferrer" aria-label="Open the cover image">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={coverImg} alt="" loading="lazy" referrerPolicy="no-referrer" />
                </a>
                <span className="att-text">
                  <a className="att-link" href={coverImg} target="_blank" rel="noopener noreferrer">Cover image (preview)</a>
                  <small><b className="tag-current">Cover</b> From the card&apos;s YouTube video until the chosen thumbnail is uploaded</small>
                </span>
                <a className="icon-btn att-open" href={coverImg} target="_blank" rel="noopener noreferrer" aria-label="Open in a new tab" title="Open"><IconExternal size={16} /></a>
              </li>
            )}
            {shownFiles.map((v) => {
              const isCurrent = v.id === current?.id;
              const words = scriptStats(v.body).words;
              return (
                <li key={v.id} className="att-row">
                  <button type="button" className="att-tile att-thumb" onClick={() => setReading(v)} aria-label={`Read ${v.fileName || "script"}`}>TXT</button>
                  <span className="att-text">
                    <button type="button" className="att-link" onClick={() => setReading(v)}>{v.fileName || "Script (pasted)"}</button>
                    <small>
                      {isCurrent ? <b className="tag-current">Current script</b> : <b className="tag-old">Old version</b>}
                      {" "}{words.toLocaleString("en-IN")} words · {v.by} · {fmtAgo(v.createdAt)}
                    </small>
                  </span>
                  <button type="button" className="icon-btn att-open" onClick={() => setReading(v)} aria-label={`Open ${v.fileName || "script"}`} title="Open"><IconExternal size={16} /></button>
                  <MiniMenu label={`Actions for ${v.fileName || "script"}`}>
                    {(close) => (
                      <>
                        <button type="button" role="menuitem" onClick={() => { close(); setReading(v); }}>Read</button>
                        <button type="button" role="menuitem" onClick={() => { close(); download(v); }}>Download</button>
                        {!isCurrent && editable && <button type="button" role="menuitem" onClick={() => { close(); run(() => restoreScriptVersion(v.id), "That version is the current script again."); }}>Make current</button>}
                        {editable && <button type="button" role="menuitem" className="is-danger" onClick={() => { close(); setConfirm(v.id); }}>Remove</button>}
                      </>
                    )}
                  </MiniMenu>
                  {confirm === v.id && (
                    <div className="att-confirm">
                      <span>Remove this file?{isCurrent && scripts.length > 1 ? " The next newest becomes the current script." : ""}</span>
                      <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={() => { setConfirm(null); run(() => deleteScriptVersion(v.id), "File removed."); }}>Remove</button>
                      <button type="button" className="btn-text btn-text-plain" onClick={() => setConfirm(null)}>Cancel</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {(scripts.length > SHOW_FIRST || uploads.length > SHOW_FIRST) && (
            <button type="button" className="btn btn-light btn-sm att-more" onClick={() => setAllFiles((v) => !v)}>
              {allFiles ? "Show fewer files" : `Show all ${fileCount} files`}
            </button>
          )}
        </div>
      )}

      {dropping && <div className="att-drop">Drop to attach</div>}

      {reading && (
        <div className="reader" role="dialog" aria-modal="true" aria-label="Script">
          <div className="reader-bar">
            <span className="card-code">{code}</span>
            <b>{reading.fileName || "Script"}{reading.id === current?.id ? " · Current" : " · Old version"}</b>
            <span className="muted-sm">{scriptStats(reading.body).words.toLocaleString("en-IN")} words · about {scriptStats(reading.body).minutes} min read aloud · {fmtDateTime(reading.createdAt)}</span>
            <button type="button" className="btn btn-light btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(reading.body); notify("ok", "Script copied."); } catch { notify("bad", "Could not copy."); } }}><IconCopy size={15} /> Copy</button>
            <button type="button" className="btn btn-light btn-sm" onClick={() => download(reading)}><IconDownload size={15} /> Download</button>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => setReading(null)}><IconClose size={18} /></button>
          </div>
          <div className="reader-text">{reading.body}</div>
        </div>
      )}
    </section>
  );
}

// ================================================================ Checklists
export function Checklists({ checklists, people, editable, notify }: {
  checklists: Checklist[]; people: Person[]; editable: boolean; notify: Notify;
}) {
  return (
    <div id="sec-checklists" className="cl-stack">
      {checklists.map((cl) => <ChecklistBlock key={cl.id} list={cl} people={people} editable={editable} notify={notify} />)}
    </div>
  );
}

export function AddChecklistPopover({ cardId, anchor, onClose, notify }: { cardId: string; anchor: HTMLElement; onClose: () => void; notify: Notify }) {
  const { pending, run } = useRun(notify);
  const [name, setName] = useState("Checklist");
  const add = () => run(() => addChecklist(cardId, name), "Checklist added.", () => {
    onClose();
    setTimeout(() => document.getElementById("sec-checklists")?.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
  });
  return (
    <Popover anchor={anchor} onClose={onClose} title="Add checklist" width={304}>
      <div className="ap">
        <label className="ap-label" htmlFor="cl-name">Title</label>
        <input id="cl-name" className="pk-search" value={name} maxLength={120} autoFocus onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && name.trim()) add(); }} />
        <button type="button" className="btn btn-dark btn-sm dc-save" disabled={pending || !name.trim()} onClick={add}>Add</button>
      </div>
    </Popover>
  );
}

function ChecklistBlock({ list, people, editable, notify }: { list: Checklist; people: Person[]; editable: boolean; notify: Notify }) {
  const { pending, run, router, start } = useRun(notify);
  const [items, setItems] = useState(list.items);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [editingTitle, setEditingTitle] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => setItems(list.items), [list.items]);

  const sorted = useMemo(() => [...items].sort((a, b) => a.position - b.position), [items]);
  const shown = list.hideChecked ? sorted.filter((i) => !i.done) : sorted;
  const shownById = new Map(shown.map((i) => [i.id, i]));
  const sort = useDragSort(shown.map((i) => i.id), (id, _from, to) => moveTo(id, to));
  const done = items.filter((i) => i.done).length;
  const pct = items.length ? Math.round((done / items.length) * 100) : 0;

  function moveTo(id: string, targetIndex: number) {
    const others = sorted.filter((i) => i.id !== id);
    const before = others[targetIndex - 1]?.position;
    const after = others[targetIndex]?.position;
    const pos = before === undefined && after === undefined ? 1024 : before === undefined ? after! / 2 : after === undefined ? before + 1024 : (before + after) / 2;
    setItems(items.map((i) => (i.id === id ? { ...i, position: pos } : i)));
    run(() => updateChecklistItem(id, { position: pos }));
  }

  return (
    <section className="bay checklist">
      <Head icon={<IconCheckBox size={18} />} title={list.title}>
        {editable && (
          <span className="cl-tools">
            {done > 0 && (
              <button type="button" className="btn btn-light btn-sm" onClick={() => run(() => updateChecklist(list.id, { hide_checked: !list.hideChecked }))}>
                {list.hideChecked ? `Show checked items (${done})` : "Hide checked items"}
              </button>
            )}
            <button type="button" className="btn btn-light btn-sm" onClick={() => setEditingTitle(true)}>Rename</button>
            {confirmDelete
              ? <button type="button" className="btn btn-danger btn-sm" onClick={() => run(() => deleteChecklist(list.id), "Checklist deleted.")}>Delete checklist</button>
              : <button type="button" className="btn btn-light btn-sm" onClick={() => setConfirmDelete(true)}>Delete</button>}
          </span>
        )}
      </Head>
      {editingTitle && (
        <div className="att-form">
          <input className="pk-search" defaultValue={list.title} maxLength={120} autoFocus aria-label="Checklist title"
            onKeyDown={(e) => { if (e.key === "Enter") { const v = e.currentTarget.value; run(() => updateChecklist(list.id, { title: v }), undefined, () => setEditingTitle(false)); } if (e.key === "Escape") setEditingTitle(false); }}
            onBlur={(e) => { const v = e.currentTarget.value; if (v.trim() && v !== list.title) run(() => updateChecklist(list.id, { title: v })); setEditingTitle(false); }} />
        </div>
      )}
      <div className="cl-progress" aria-label={`${pct}% done`}>
        <span className="cl-pct">{pct}%</span>
        <span className={`cl-bar${pct === 100 ? " is-full" : ""}`}><i style={{ width: `${pct}%` }} /></span>
      </div>
      <ul className="cl-items" {...sort.listProps}>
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
      {list.hideChecked && done > 0 && <p className="att-empty">{done} checked item{done === 1 ? "" : "s"} hidden.</p>}
      {editable && (adding ? (
        <div className="att-form">
          <textarea className="pk-area" rows={2} maxLength={500} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Add an item" aria-label="New item"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (text.trim()) run(() => addChecklistItem(list.id, text), undefined, () => setText("")); }
              if (e.key === "Escape") setAdding(false);
            }} />
          <div className="bay-actions">
            <button type="button" className="btn btn-dark btn-sm" disabled={pending || !text.trim()} onClick={() => run(() => addChecklistItem(list.id, text), undefined, () => setText(""))}>Add</button>
            <button type="button" className="btn-text btn-text-plain" onClick={() => setAdding(false)}>Close</button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-light btn-sm cl-add" onClick={() => setAdding(true)}>Add an item</button>
      ))}
    </section>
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
  const [popState, setPopState] = useState<{ kind: "date" | "member" | "menu"; el: HTMLElement } | null>(null);
  const pop = popState?.kind ?? null;
  const setPop = (v: null) => { if (v === null) setPopState(null); };
  const openPop = (kind: "date" | "member" | "menu", el: HTMLElement) => setPopState((cur) => (cur?.kind === kind ? null : { kind, el }));
  const [q, setQ] = useState("");
  const assignee = people.find((p) => p.id === item.assignee);

  return (
    <li
      className={`cl-row${item.done ? " is-done" : ""}${dragging ? " is-dragging" : ""}${pop ? " has-pop" : ""}`}
      draggable={editable && !editing}
      {...sortProps}
      onKeyDown={(e) => {
        if (!editable || !e.altKey) return;
        if (e.key === "ArrowUp") { e.preventDefault(); onMove(-1); }
        if (e.key === "ArrowDown") { e.preventDefault(); onMove(1); }
      }}
    >
      <input type="checkbox" className="cl-check" checked={item.done} disabled={!editable} onChange={onToggle} aria-label={`Done: ${item.text}`} />
      {editing ? (
        <textarea className="pk-area cl-edit" rows={2} defaultValue={item.text} maxLength={500} autoFocus aria-label="Item text"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); const v = e.currentTarget.value.trim(); if (v && v !== item.text) onText(v); setEditing(false); }
            if (e.key === "Escape") { e.stopPropagation(); setEditing(false); }
          }}
          onBlur={(e) => { const v = e.currentTarget.value.trim(); if (v && v !== item.text) onText(v); setEditing(false); }} />
      ) : (
        <button type="button" className="cl-text" onClick={() => editable && setEditing(true)} title={editable ? "Click to edit; Alt + arrow keys to reorder" : undefined}>
          {item.text}
        </button>
      )}
      <span className="cl-meta">
        {item.due && (
          <span className={`badge badge-due is-${item.done ? "done" : dueState(item.due, false)}`}><IconClock size={12} /> {dueShort(item.due)}</span>
        )}
        {assignee && <Avatar name={assignee.name} size={22} />}
      </span>
      {editable && (
        <span className="cl-icons">
          <button type="button" className="icon-btn" aria-label="Set a date" title="Date" onClick={(e) => openPop("date", e.currentTarget)}><IconClock size={15} /></button>
          <button type="button" className="icon-btn" aria-label="Assign a member" title="Assign" onClick={(e) => openPop("member", e.currentTarget)}><IconPeople size={15} /></button>
          <button type="button" className="icon-btn" aria-label="Item actions" title="Actions" onClick={(e) => openPop("menu", e.currentTarget)}><IconMore size={15} /></button>
        </span>
      )}
      {popState?.kind === "date" && (
        <Popover anchor={popState.el} onClose={() => setPop(null)} title="Dates" align="end">
          <DateCalendar
            value={item.due}
            onSave={(iso) => { onDue(iso); setPop(null); }}
            onRemove={() => { onDue(null); setPop(null); }}
          />
        </Popover>
      )}
      {popState?.kind === "member" && (
        <Popover anchor={popState.el} onClose={() => setPop(null)} title="Assign" width={300} align="end">
          {(() => {
            // Same look as the card's Members popup: search, then "Assigned" and "Board members".
            const needle = q.trim().toLowerCase();
            const match = people.filter((p) => p.name.toLowerCase().includes(needle));
            const on = match.filter((p) => p.id === item.assignee);
            const rest = match.filter((p) => p.id !== item.assignee);
            const row = (p: Person) => {
              const isOn = p.id === item.assignee;
              return (
                <li key={p.id}>
                  <button type="button" className={`pm-row${isOn ? " is-on" : ""}`} aria-pressed={isOn}
                    title={isOn ? `Unassign ${p.name}` : `Assign ${p.name}`}
                    onClick={() => { onAssign(isOn ? null : p.id); setPop(null); }}>
                    <Avatar name={p.name} size={32} />
                    <span className="pm-name">{p.name}</span>
                    {isOn && <IconCheck size={15} />}
                  </button>
                </li>
              );
            };
            return (
              <div className="pk pm">
                <input className="pk-search" value={q} autoFocus onChange={(e) => setQ(e.target.value)} placeholder="Search members" aria-label="Search board members" />
                {people.length === 0 && <p className="pk-empty">Nobody is on this board yet.</p>}
                {on.length > 0 && (<><p className="pm-head">Assigned</p><ul className="pm-list">{on.map(row)}</ul></>)}
                {rest.length > 0 && (<><p className="pm-head">Board members</p><ul className="pm-list">{rest.map(row)}</ul></>)}
                {people.length > 0 && match.length === 0 && <p className="pk-empty">Nobody matches.</p>}
              </div>
            );
          })()}
        </Popover>
      )}
      {popState?.kind === "menu" && (
        <Popover anchor={popState.el} onClose={() => setPop(null)} title="Item actions" width={240} align="end">
          <div className="mm-list" role="menu">
            <button type="button" role="menuitem" onClick={() => { setPop(null); onConvert(); }}>Convert to card</button>
            <button type="button" role="menuitem" className="is-danger" onClick={() => { setPop(null); onDelete(); }}>Delete</button>
          </div>
        </Popover>
      )}
    </li>
  );
}

// ================================================================ card ⋯ menu
export function CardMenu({ cardId, code, number, joined, template, canEdit, canManage = false, onOpenMove, onOpenCopy, notify, onArchived, onDeleted }: {
  cardId: string; code: string; number: number; joined: boolean; template: boolean; canEdit: boolean; canManage?: boolean;
  onOpenMove: (el: HTMLElement | null) => void; onOpenCopy: (el: HTMLElement | null) => void; notify: Notify; onArchived: () => void; onDeleted?: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const { run, start } = useRun(notify);
  const btn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const link = typeof window !== "undefined" ? `${window.location.origin}/b/${code}?card=${number}` : "";
  const item = (icon: React.ReactNode, label: string, onClick: () => void, cls = "") => (
    <button type="button" role="menuitem" className={`cm-item ${cls}`} onClick={() => { setOpen(false); onClick(); }}>
      <span className="cm-ico" aria-hidden="true">{icon}</span><span className="cm-text">{label}</span>
    </button>
  );
  return (
    <>
      <button ref={btn} type="button" className="icon-btn modal-tool" aria-label="Card actions" aria-expanded={open} onClick={() => { setAsking(false); setOpen((v) => !v); }}><IconMore size={18} /></button>
      {open && asking && (
        <Popover anchor={btn.current} onClose={() => { setAsking(false); setOpen(false); }} width={320} align="end">
          <DeleteCardConfirm cardId={cardId} code={`${code}-${String(number).padStart(3, "0")}`}
            onDeleted={() => { setOpen(false); onDeleted?.(); }} onCancel={() => setAsking(false)} onError={(t) => notify("bad", t)} />
        </Popover>
      )}
      {open && !asking && (
        <Popover anchor={btn.current} onClose={() => setOpen(false)} title="Card actions" width={250} align="end">
        <div className="cm-list cm-themed" role="menu">
          {canEdit && <p className="cm-label">Card</p>}
          {canEdit && item(<IconPeople size={16} />, joined ? "Leave" : "Join", () => run(() => joinCard(cardId, !joined), joined ? "You left the card." : "You joined the card."))}
          {canEdit && item(<IconMove size={16} />, "Move", () => onOpenMove(btn.current))}
          {canEdit && item(<IconCopy size={16} />, "Copy", () => onOpenCopy(btn.current))}
          {canEdit && item(<IconCheckBox size={16} />, template ? "Stop using as template" : "Make template", () => run(() => setCardTemplate(cardId, !template), template ? "No longer a template." : "This card is now a template: copy it to start new cards."))}
          <span className="cm-sep" />
          <p className="cm-label">Download, share and remove</p>
          {item(<IconZip size={16} />, "Download card (ZIP)", () => start(() => downloadCardZip(cardId, notify)))}
          {item(<IconShare size={16} />, "Share (copy link)", async () => { try { await navigator.clipboard.writeText(link); notify("ok", "Card link copied. Only people on this board can open it."); } catch { notify("bad", "Could not copy the link."); } })}
          {canManage && item(<IconCopy size={16} />, "Copy card ID (for n8n)", async () => { try { await navigator.clipboard.writeText(cardId); notify("ok", `Card ID copied: ${cardId}`); } catch { notify("bad", "Could not copy."); } })}
          {canEdit && item(<IconArchive size={16} />, "Archive", () => start(async () => {
            const r = await setCardArchived(cardId, true);
            if (!r.ok) return notify("bad", r.error);
            onArchived();
          }))}
          {canManage && (
            <button type="button" role="menuitem" className="cm-item is-danger" onClick={() => setAsking(true)}>
              <span className="cm-ico" aria-hidden="true"><IconTrash size={16} /></span><span className="cm-text">Delete for good</span>
            </button>
          )}
        </div>
        </Popover>
      )}
    </>
  );
}
