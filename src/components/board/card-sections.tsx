"use client";

// Phase 4.6 card sections, used inside the opened card (card-panel.tsx):
//   Attachments   links (YouTube, Frame.io, any site) and files (.txt scripts now;
//                 images and MP3 with file storage), detected automatically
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
  IconArchive, IconCheckBox, IconClock, IconClose, IconCopy, IconDownload, IconLink,
  IconMore, IconMove, IconPaperclip, IconPeople, IconShare,
} from "@/components/icons";
import { scriptStats } from "@/lib/card-rules";
import { detectLink, PROVIDER_NAME, providerOf } from "@/lib/link-kind";
import { dueShort, dueState, istParts, istToIso } from "@/lib/due";
import { fmtAgo, fmtDateTime } from "@/lib/format";

export type CardLink = { id: string; kind: "video" | "short" | "link"; title: string; url: string; createdAt: string };
export type ScriptVersion = { id: string; body: string; source: "paste" | "upload"; fileName: string; createdAt: string; by: string };
export type ChecklistItem = { id: string; text: string; done: boolean; position: number; due: string | null; assignee: string | null };
export type Checklist = { id: string; title: string; hideChecked: boolean; items: ChecklistItem[] };
type Person = { id: string; name: string };
export type Notify = (kind: "ok" | "bad", text: string, undo?: () => void) => void;

function useRun(notify: Notify) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, okText?: string, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) notify("bad", r.error ?? "Something went wrong.");
      else { if (okText) notify("ok", okText); after?.(); }
      router.refresh();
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
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("mousedown", onDown); window.removeEventListener("keydown", onKey, true); };
  }, [open]);
  return (
    <span className="mm" ref={box}>
      <button type="button" className="icon-btn mm-btn" aria-label={label} aria-expanded={open} onClick={() => setOpen((v) => !v)}><IconMore size={16} /></button>
      {open && <span className="mm-pop" role="menu">{children(() => setOpen(false))}</span>}
    </span>
  );
}

// ================================================================ Attachments
// One section, like Trello: links (any site) and files. The type is detected
// automatically. YouTube and Frame.io links show their logo and real title.
// Files: .txt scripts are stored as text now (the newest is the current
// script, 3 older ones are kept). Images and MP3 need file storage (phase 5).

const SHOW_FIRST = 4;
const FILE_LATER = /\.(mp3|wav|m4a|jpe?g|png|webp)$/i;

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

function AttachPop({ cardId, onFiles, onClose, notify }: { cardId: string; onFiles: (f: FileList | null) => void; onClose: () => void; notify: Notify }) {
  const { pending, run } = useRun(notify);
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const info = url.trim() ? detectLink(url) : null;
  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) onClose(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("mousedown", onDown); window.removeEventListener("keydown", onKey, true); };
  }, [onClose]);
  const insert = () => { if (info?.ok) run(() => addAttachmentLink(cardId, url, text), "Attached.", onClose); };
  return (
    <div className="ap" ref={box} role="dialog" aria-label="Attach">
      <div className="ap-head">
        <span />
        <h4>Attach</h4>
        <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><IconClose size={16} /></button>
      </div>
      <p className="ap-label">Attach a file from your computer</p>
      <p className="ap-help">You can also drag and drop files onto the Attachments section.</p>
      <label className="btn btn-light btn-sm ap-file">
        Choose a file
        <input type="file" hidden multiple accept=".txt,text/plain,.mp3,.wav,.m4a,.jpg,.jpeg,.png,.webp" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; onClose(); }} />
      </label>
      <p className="ap-help">Text (.txt) scripts attach now. Images and MP3 files arrive with file storage.</p>
      <hr className="ap-sep" />
      <label className="ap-label" htmlFor="ap-url">Paste a link <span className="req">*</span></label>
      <div className={`ap-input${info && !info.ok ? " is-bad" : ""}`}>
        {info?.ok ? <ProviderLogo url={info.url} size={18} /> : <IconLink size={16} />}
        <input id="ap-url" autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="YouTube, Frame.io or any link" inputMode="url" spellCheck={false}
          onKeyDown={(e) => { if (e.key === "Enter") insert(); }} />
      </div>
      {info && !info.ok && <p className="field-msg">{info.error}</p>}
      {info?.ok && (
        <p className="ap-detect">
          {info.provider === "youtube" ? (info.kind === "short" ? "YouTube Short" : "YouTube video") : info.provider === "frameio" ? "Frame.io video" : `Link to ${info.host.replace(/^www\./, "")}`}
          {info.provider !== "other" && !text.trim() && " · the title is filled in for you"}
        </p>
      )}
      <label className="ap-label" htmlFor="ap-text">Display text (optional)</label>
      <input id="ap-text" className="pk-search" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="Text to display"
        onKeyDown={(e) => { if (e.key === "Enter") insert(); }} />
      <p className="ap-help">Give this link a title or description.</p>
      <div className="ap-foot">
        <button type="button" className="btn-text btn-text-plain" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-dark btn-sm" disabled={pending || !info?.ok} onClick={insert}>{pending ? "Adding…" : "Insert"}</button>
      </div>
    </div>
  );
}

export function Attachments({ cardId, code, links, scripts, editable, notify, openSignal }: {
  cardId: string; code: string; links: CardLink[]; scripts: ScriptVersion[]; editable: boolean; notify: Notify; openSignal: number;
}) {
  const { pending, run } = useRun(notify);
  const [adding, setAdding] = useState(false);
  const [allLinks, setAllLinks] = useState(false);
  const [allFiles, setAllFiles] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editUrl, setEditUrl] = useState("");
  const [editText, setEditText] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);
  const [reading, setReading] = useState<ScriptVersion | null>(null);
  const [dropping, setDropping] = useState(false);
  const current = scripts[0];
  useEffect(() => { if (openSignal && editable) setAdding(true); }, [openSignal, editable]);
  useEffect(() => {
    if (!reading) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setReading(null); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [reading]);

  async function addFiles(list: FileList | null) {
    for (const f of Array.from(list ?? [])) {
      if (/\.txt$/i.test(f.name)) {
        if (f.size > 1_000_000) { notify("bad", `${f.name} is too large (1 MB at most).`); continue; }
        const body = await f.text();
        if (!body.trim()) { notify("bad", `${f.name} is empty.`); continue; }
        run(() => saveScriptVersion(cardId, body, "upload", f.name), `${f.name} attached as the current script.`);
      } else if (FILE_LATER.test(f.name)) {
        notify("bad", `${f.name}: images and MP3 files can be attached once file storage is switched on (the next phase).`);
      } else {
        notify("bad", `${f.name}: attach .txt, .mp3, .jpg or .png files, or paste a link.`);
      }
    }
  }

  function download(v: ScriptVersion) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([v.body], { type: "text/plain;charset=utf-8" }));
    a.download = v.fileName || `${code}-script.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const shownLinks = allLinks ? links : links.slice(0, SHOW_FIRST);
  const shownFiles = allFiles ? scripts : scripts.slice(0, SHOW_FIRST);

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
          <span className="ap-anchor">
            <button type="button" className="btn btn-light btn-sm bay-add" aria-expanded={adding} onClick={() => setAdding((v) => !v)}>Add</button>
            {adding && <AttachPop cardId={cardId} notify={notify} onFiles={(f) => void addFiles(f)} onClose={() => setAdding(false)} />}
          </span>
        )}
      </Head>

      {links.length === 0 && scripts.length === 0 && (
        <p className="att-empty">Nothing attached yet. Paste YouTube, Frame.io or any link, or drop a .txt script here.</p>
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

      {scripts.length > 0 && (
        <div className="att-group">
          <p className="att-title">Files</p>
          <ul className="att-list">
            {shownFiles.map((v) => {
              const isCurrent = v.id === current?.id;
              const words = scriptStats(v.body).words;
              return (
                <li key={v.id} className="att-row">
                  <button type="button" className="att-tile" onClick={() => setReading(v)} aria-label={`Read ${v.fileName || "script"}`}>TXT</button>
                  <span className="att-text">
                    <button type="button" className="att-link" onClick={() => setReading(v)}>{v.fileName || "Script (pasted)"}</button>
                    <small>
                      {isCurrent ? <b className="tag-current">Current script</b> : <b className="tag-old">Old version</b>}
                      {" "}{words.toLocaleString("en-IN")} words · {v.by} · {fmtAgo(v.createdAt)}
                    </small>
                  </span>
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
          {scripts.length > SHOW_FIRST && (
            <button type="button" className="btn btn-light btn-sm att-more" onClick={() => setAllFiles((v) => !v)}>
              {allFiles ? "Show fewer files" : `Show ${scripts.length - SHOW_FIRST} more file${scripts.length - SHOW_FIRST === 1 ? "" : "s"}`}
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
export function Checklists({ cardId, checklists, people, editable, notify, openSignal }: {
  cardId: string; checklists: Checklist[]; people: Person[]; editable: boolean; notify: Notify; openSignal: number;
}) {
  const { pending, run } = useRun(notify);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("Checklist");
  useEffect(() => { if (openSignal && editable) setNaming(true); }, [openSignal, editable]);
  return (
    <div id="sec-checklists">
      {checklists.map((cl) => <ChecklistBlock key={cl.id} list={cl} people={people} editable={editable} notify={notify} />)}
      {naming && editable && (
        <section className="bay">
          <Head icon={<IconCheckBox size={18} />} title="New checklist" />
          <div className="att-form">
            <input className="pk-search" value={name} maxLength={120} autoFocus onChange={(e) => setName(e.target.value)} aria-label="Checklist title"
              onKeyDown={(e) => { if (e.key === "Enter") run(() => addChecklist(cardId, name), "Checklist added.", () => { setNaming(false); setName("Checklist"); }); }} />
            <div className="bay-actions">
              <button type="button" className="btn btn-dark btn-sm" disabled={pending} onClick={() => run(() => addChecklist(cardId, name), "Checklist added.", () => { setNaming(false); setName("Checklist"); })}>Add checklist</button>
              <button type="button" className="btn-text btn-text-plain" onClick={() => setNaming(false)}>Cancel</button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function ChecklistBlock({ list, people, editable, notify }: { list: Checklist; people: Person[]; editable: boolean; notify: Notify }) {
  const { pending, run, router, start } = useRun(notify);
  const [items, setItems] = useState(list.items);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [editingTitle, setEditingTitle] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  useEffect(() => setItems(list.items), [list.items]);

  const sorted = useMemo(() => [...items].sort((a, b) => a.position - b.position), [items]);
  const shown = list.hideChecked ? sorted.filter((i) => !i.done) : sorted;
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
      <ul className="cl-items">
        {shown.map((it, idx) => (
          <ChecklistRow
            key={it.id}
            item={it}
            people={people}
            editable={editable}
            dragging={dragId === it.id}
            onDragStart={() => setDragId(it.id)}
            onDragEnd={() => setDragId(null)}
            onDropHere={() => { if (dragId && dragId !== it.id) moveTo(dragId, idx); setDragId(null); }}
            onMove={(dir) => moveTo(it.id, Math.max(0, Math.min(sorted.length - 1, sorted.findIndex((x) => x.id === it.id) + dir)))}
            onToggle={() => { setItems(items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x))); run(() => updateChecklistItem(it.id, { done: !it.done })); }}
            onText={(v) => run(() => updateChecklistItem(it.id, { text: v }))}
            onDue={(iso) => run(() => updateChecklistItem(it.id, { due_at: iso }), iso ? "Date set." : "Date removed.")}
            onAssign={(uid) => run(() => updateChecklistItem(it.id, { assignee_id: uid }), uid ? "Assigned." : "Unassigned.")}
            onDelete={() => start(async () => {
              setItems(items.filter((x) => x.id !== it.id));
              const r = await deleteChecklistItem(it.id);
              if (!r.ok) { notify("bad", r.error); router.refresh(); return; }
              notify("ok", "Item deleted.", () => start(async () => { await restoreChecklistItem(r.item); router.refresh(); }));
              router.refresh();
            })}
            onConvert={() => start(async () => {
              const r = await convertItemToCard(it.id);
              if (!r.ok) return notify("bad", r.error);
              setItems(items.filter((x) => x.id !== it.id));
              notify("ok", `Converted to ${r.code}-${String(r.number).padStart(3, "0")}.`, () => start(async () => {
                await setCardArchived(r.cardId, true);
                await restoreChecklistItem(r.item);
                router.refresh();
              }));
              router.refresh();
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
  item, people, editable, dragging, onDragStart, onDragEnd, onDropHere, onMove, onToggle, onText, onDue, onAssign, onDelete, onConvert,
}: {
  item: ChecklistItem; people: Person[]; editable: boolean; dragging: boolean;
  onDragStart: () => void; onDragEnd: () => void; onDropHere: () => void; onMove: (dir: -1 | 1) => void;
  onToggle: () => void; onText: (v: string) => void; onDue: (iso: string | null) => void; onAssign: (uid: string | null) => void;
  onDelete: () => void; onConvert: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [pop, setPop] = useState<null | "date" | "member" | "menu">(null);
  const box = useRef<HTMLLIElement>(null);
  const start = item.due ? istParts(item.due) : { date: "", time: "18:00" };
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(start.time);
  const [q, setQ] = useState("");
  const assignee = people.find((p) => p.id === item.assignee);

  useEffect(() => {
    if (!pop) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setPop(null); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setPop(null); } };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("mousedown", onDown); window.removeEventListener("keydown", onKey, true); };
  }, [pop]);

  return (
    <li
      ref={box}
      className={`cl-row${item.done ? " is-done" : ""}${dragging ? " is-dragging" : ""}${pop ? " has-pop" : ""}`}
      draggable={editable && !editing}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; onDragStart(); }}
      onDragEnd={onDragEnd}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); onDropHere(); }}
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
          <button type="button" className="icon-btn" aria-label="Set a date" title="Date" onClick={() => setPop(pop === "date" ? null : "date")}><IconClock size={15} /></button>
          <button type="button" className="icon-btn" aria-label="Assign a member" title="Assign" onClick={() => setPop(pop === "member" ? null : "member")}><IconPeople size={15} /></button>
          <button type="button" className="icon-btn" aria-label="Item actions" title="Actions" onClick={() => setPop(pop === "menu" ? null : "menu")}><IconMore size={15} /></button>
        </span>
      )}
      {pop === "date" && (
        <div className="cl-pop pk" role="dialog" aria-label="Item date">
          <p className="pk-title">Date</p>
          <div className="pk-dates">
            <label><span>Date</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <label><span>Time (India)</span><input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
          </div>
          <div className="pk-row">
            <button type="button" className="btn btn-dark btn-sm" disabled={!date} onClick={() => { const iso = istToIso(date, time || "18:00"); if (iso) onDue(iso); setPop(null); }}>Save</button>
            {item.due && <button type="button" className="btn-text btn-text-plain" onClick={() => { onDue(null); setPop(null); }}>Clear</button>}
          </div>
        </div>
      )}
      {pop === "member" && (
        <div className="cl-pop pk" role="dialog" aria-label="Assign a member">
          <p className="pk-title">Assign</p>
          <input className="pk-search" value={q} autoFocus onChange={(e) => setQ(e.target.value)} placeholder="Search board members" aria-label="Search board members" />
          <ul className="pk-people">
            {people.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())).map((p) => (
              <li key={p.id}>
                <button type="button" className={p.id === item.assignee ? "is-on" : ""} aria-pressed={p.id === item.assignee}
                  onClick={() => { onAssign(p.id === item.assignee ? null : p.id); setPop(null); }}>
                  <Avatar name={p.name} size={24} /><span>{p.name}</span>
                </button>
              </li>
            ))}
            {people.length === 0 && <li className="pk-empty">Nobody is on this board yet.</li>}
          </ul>
        </div>
      )}
      {pop === "menu" && (
        <div className="cl-pop cl-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => { setPop(null); onConvert(); }}>Convert to card</button>
          <button type="button" role="menuitem" className="is-danger" onClick={() => { setPop(null); onDelete(); }}>Delete</button>
        </div>
      )}
    </li>
  );
}

// ================================================================ card ⋯ menu
export function CardMenu({ cardId, code, number, joined, template, canEdit, onOpenMove, onOpenCopy, notify, onArchived }: {
  cardId: string; code: string; number: number; joined: boolean; template: boolean; canEdit: boolean;
  onOpenMove: () => void; onOpenCopy: () => void; notify: Notify; onArchived: () => void;
}) {
  const { run, start, router } = useRun(notify);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey, true);
    setTimeout(() => box.current?.querySelector<HTMLElement>(".cm-pop button")?.focus(), 0);
    return () => { document.removeEventListener("mousedown", onDown); window.removeEventListener("keydown", onKey, true); };
  }, [open]);
  const link = typeof window !== "undefined" ? `${window.location.origin}/b/${code}?card=${number}` : "";
  const item = (icon: React.ReactNode, label: string, onClick: () => void, cls = "") => (
    <button type="button" role="menuitem" className={cls} onClick={() => { setOpen(false); onClick(); }}>{icon} {label}</button>
  );
  return (
    <div className="cm" ref={box}>
      <button type="button" className="icon-btn modal-tool" aria-label="Card actions" aria-expanded={open} onClick={() => setOpen((v) => !v)}><IconMore size={18} /></button>
      {open && (
        <div className="cm-pop" role="menu">
          {canEdit && item(<IconPeople size={16} />, joined ? "Leave" : "Join", () => run(() => joinCard(cardId, !joined), joined ? "You left the card." : "You joined the card."))}
          {canEdit && item(<IconMove size={16} />, "Move", onOpenMove)}
          {canEdit && item(<IconCopy size={16} />, "Copy", onOpenCopy)}
          {canEdit && item(<IconCheckBox size={16} />, template ? "Stop using as template" : "Make template", () => run(() => setCardTemplate(cardId, !template), template ? "No longer a template." : "This card is now a template: copy it to start new cards."))}
          <span className="cm-sep" />
          {item(<IconShare size={16} />, "Share (copy link)", async () => { try { await navigator.clipboard.writeText(link); notify("ok", "Card link copied. Only people on this board can open it."); } catch { notify("bad", "Could not copy the link."); } })}
          {canEdit && item(<IconArchive size={16} />, "Archive", () => start(async () => {
            const r = await setCardArchived(cardId, true);
            if (!r.ok) return notify("bad", r.error);
            onArchived();
            router.refresh();
          }), "is-danger")}
        </div>
      )}
    </div>
  );
}
