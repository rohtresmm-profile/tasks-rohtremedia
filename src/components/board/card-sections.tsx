"use client";

// Phase 4.6 card sections, used inside the opened card (card-panel.tsx):
//   VideosShorts  Frame.io links only, typed Video or Short (never uploads)
//   AudioSection  MP3 files; uploads switch on with file storage (phase 5)
//   ScriptSection paste text or upload a .txt; versions (Current + 3 old)
//   Checklists    items with due date, assignee and a menu (Convert to card, Delete)
//   CardMenu      the ⋯ in the card header: Join, Move, Copy, Make template, Share, Archive
// Each section only accepts its own kind of content, so automations always
// read the right field.
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { setCardArchived } from "@/app/(app)/b/actions";
import {
  addCardLink, addChecklist, addChecklistItem, convertItemToCard, deleteCardLink, deleteChecklist, deleteChecklistItem,
  joinCard, restoreChecklistItem, restoreScriptVersion, saveScriptVersion, setCardTemplate, updateCardLink, updateChecklist,
  updateChecklistItem,
} from "@/app/(app)/b/phase46-actions";
import { Avatar } from "@/components/brand";
import {
  IconArchive, IconAudio, IconCheckBox, IconClock, IconClose, IconCopy, IconDownload, IconExternal, IconFilm, IconLink,
  IconMore, IconMove, IconPeople, IconScript, IconShare, IconShort, IconUpload,
} from "@/components/icons";
import { Select } from "@/components/ui/select";
import { checkFrameio, scriptStats } from "@/lib/card-rules";
import { dueShort, dueState, istParts, istToIso } from "@/lib/due";
import { fmtAgo, fmtDateTime } from "@/lib/format";

export type CardLink = { id: string; kind: "video" | "short"; title: string; url: string; createdAt: string };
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

// ================================================================ Videos and Shorts
export function VideosShorts({ cardId, links, editable, notify, openSignal }: {
  cardId: string; links: CardLink[]; editable: boolean; notify: Notify; openSignal: number;
}) {
  const { pending, run } = useRun(notify);
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<"video" | "short">("video");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editKind, setEditKind] = useState<"video" | "short">("video");
  const [confirm, setConfirm] = useState<string | null>(null);
  const check = url.trim() ? checkFrameio(url) : null;
  useEffect(() => { if (openSignal && editable) setAdding(true); }, [openSignal, editable]);

  const groups: { kind: "video" | "short"; label: string; icon: React.ReactNode }[] = [
    { kind: "video", label: "Videos", icon: <IconFilm size={15} /> },
    { kind: "short", label: "Shorts", icon: <IconShort size={15} /> },
  ];

  return (
    <section className="bay" id="sec-videos">
      <Head icon={<IconFilm size={18} />} title="Videos and Shorts" note="Frame.io share links only">
        {editable && !adding && <button type="button" className="btn btn-light btn-sm bay-add" onClick={() => setAdding(true)}>Add</button>}
      </Head>
      {groups.map((g) => {
        const list = links.filter((l) => l.kind === g.kind);
        return (
          <div key={g.kind} className="att-group">
            <p className="att-title">{g.icon} {g.label} <em>{list.length}</em></p>
            {list.length === 0 ? <p className="att-empty">No {g.label.toLowerCase()} yet.</p> : (
              <ul className="att-list">
                {list.map((l) => (
                  <li key={l.id} className="att-row">
                    {editing === l.id ? (
                      <div className="att-edit">
                        <input className="pk-search" value={editTitle} maxLength={120} onChange={(e) => setEditTitle(e.target.value)} aria-label="Title" placeholder="Title" />
                        <Select ariaLabel="Type" size="sm" value={editKind} onChange={(v) => setEditKind(v as "video" | "short")}
                          options={[{ value: "video", label: "Video" }, { value: "short", label: "Short" }]} />
                        <button type="button" className="btn btn-dark btn-sm" disabled={pending}
                          onClick={() => run(() => updateCardLink(l.id, editKind, editTitle), "Saved.", () => setEditing(null))}>Save</button>
                        <button type="button" className="btn-text btn-text-plain" onClick={() => setEditing(null)}>Cancel</button>
                      </div>
                    ) : (
                      <>
                        <span className="att-icon">{g.kind === "short" ? <IconShort size={16} /> : <IconFilm size={16} />}</span>
                        <span className="att-text">
                          <a href={l.url} target="_blank" rel="noopener noreferrer">{l.title || (g.kind === "short" ? "Short" : "Video")}</a>
                          <small>{new URL(l.url).host} · added {fmtAgo(l.createdAt)}</small>
                        </span>
                        <a className="icon-btn" href={l.url} target="_blank" rel="noopener noreferrer" aria-label="Open in a new tab"><IconExternal size={15} /></a>
                        <MiniMenu label={`Actions for ${l.title || "link"}`}>
                          {(close) => (
                            <>
                              <button type="button" role="menuitem" disabled={!editable} onClick={() => { close(); setEditing(l.id); setEditTitle(l.title); setEditKind(l.kind); }}>Edit</button>
                              <button type="button" role="menuitem" onClick={async () => { close(); try { await navigator.clipboard.writeText(l.url); notify("ok", "Link copied."); } catch { notify("bad", "Could not copy."); } }}>Copy link</button>
                              <button type="button" role="menuitem" className="is-danger" disabled={!editable} onClick={() => { close(); setConfirm(l.id); }}>Remove</button>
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
            )}
          </div>
        );
      })}
      {adding && editable && (
        <div className="att-form">
          <div className="seg seg-sm" role="tablist" aria-label="Type">
            <button type="button" className={kind === "video" ? "is-on" : ""} onClick={() => setKind("video")}>Video</button>
            <button type="button" className={kind === "short" ? "is-on" : ""} onClick={() => setKind("short")}>Short</button>
          </div>
          <input className="pk-search" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={kind === "short" ? "Title, for example Short 1" : "Title, for example Final video"} aria-label="Title" />
          <div className={`link-input${check && !check.ok ? " is-bad" : ""}`}>
            <IconLink size={16} />
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://f.io/…" aria-label="Frame.io share link" inputMode="url" spellCheck={false} />
          </div>
          {check && !check.ok && <p className="field-msg">{check.error}</p>}
          <div className="bay-actions">
            <button type="button" className="btn btn-dark btn-sm" disabled={pending || !check?.ok}
              onClick={() => run(() => addCardLink(cardId, kind, title, url), `${kind === "short" ? "Short" : "Video"} added.`, () => { setTitle(""); setUrl(""); })}>
              Add {kind === "short" ? "short" : "video"}
            </button>
            <button type="button" className="btn-text btn-text-plain" onClick={() => setAdding(false)}>Close</button>
          </div>
        </div>
      )}
    </section>
  );
}

// ================================================================ Audio
export function AudioSection() {
  return (
    <section className="bay" id="sec-audio">
      <Head icon={<IconAudio size={18} />} title="Audio" note="MP3 · up to 30 MB · deleted 15 days after Published" />
      <div className="att-group">
        <p className="att-title"><IconAudio size={15} /> Voice-over files <em>0</em></p>
        <div className="dropzone dropzone-soon" aria-disabled="true">
          <IconUpload size={18} /> MP3 uploads switch on with file storage (the next phase). The player, rename, replace, download and expiry date appear here then.
        </div>
      </div>
    </section>
  );
}

// ================================================================ Script
export function ScriptSection({ cardId, code, versions, editable, notify, openSignal }: {
  cardId: string; code: string; versions: ScriptVersion[]; editable: boolean; notify: Notify; openSignal: number;
}) {
  const { pending, run } = useRun(notify);
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState("");
  const [reading, setReading] = useState<ScriptVersion | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const current = versions[0];
  const old = versions.slice(1);
  useEffect(() => { if (openSignal && editable) setWriting(true); }, [openSignal, editable]);
  // Esc closes the reader first (before the card itself).
  useEffect(() => {
    if (!reading) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setReading(null); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [reading]);

  async function upload(f: File | undefined) {
    if (!f) return;
    if (!/\.txt$/i.test(f.name) || (f.type && f.type !== "text/plain")) return notify("bad", "Only .txt files can be added as a script. Audio goes in Audio, videos in Videos and Shorts.");
    if (f.size > 1_000_000) return notify("bad", "That text file is too large (1 MB at most).");
    const body = await f.text();
    if (!body.trim()) return notify("bad", "That file is empty.");
    run(() => saveScriptVersion(cardId, body, "upload", f.name), `${f.name} is now the current script.`);
    if (file.current) file.current.value = "";
  }

  function download(v: ScriptVersion) {
    const blob = new Blob([v.body], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = v.fileName || `${code}-script.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const Row = ({ v, isCurrent }: { v: ScriptVersion; isCurrent: boolean }) => {
    const s = scriptStats(v.body);
    return (
      <li className="att-row">
        <span className="att-icon att-txt">TXT</span>
        <span className="att-text">
          <button type="button" className="att-link" onClick={() => setReading(v)}>{v.fileName || (isCurrent ? "Script" : "Earlier script")}</button>
          <small>{isCurrent ? <b className="tag-current">Current</b> : <b className="tag-old">Old</b>} {s.words.toLocaleString("en-IN")} words · {v.by} · {fmtAgo(v.createdAt)}</small>
        </span>
        <MiniMenu label="Script actions">
          {(close) => (
            <>
              <button type="button" role="menuitem" onClick={() => { close(); setReading(v); }}>Read</button>
              <button type="button" role="menuitem" onClick={() => { close(); download(v); }}>Download .txt</button>
              {!isCurrent && editable && <button type="button" role="menuitem" onClick={() => { close(); run(() => restoreScriptVersion(v.id), "That version is current again."); }}>Make current</button>}
            </>
          )}
        </MiniMenu>
      </li>
    );
  };

  return (
    <section className="bay" id="sec-script">
      <Head icon={<IconScript size={18} />} title="Script" note={current ? `${scriptStats(current.body).words.toLocaleString("en-IN")} words · about ${scriptStats(current.body).minutes} min read aloud` : ".txt upload or paste"}>
        {editable && !writing && <button type="button" className="btn btn-light btn-sm bay-add" onClick={() => setWriting(true)}>Add</button>}
      </Head>
      {versions.length === 0 && !writing && <p className="att-empty">No script yet.</p>}
      {versions.length > 0 && (
        <ul className="att-list">
          <Row v={current} isCurrent />
          {old.map((v) => <Row key={v.id} v={v} isCurrent={false} />)}
        </ul>
      )}
      {current && <button type="button" className="btn btn-light btn-sm script-read" onClick={() => setReading(current)}>View whole script</button>}

      {writing && editable && (
        <div className="att-form">
          <textarea className="area area-script" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste or write the script here" aria-label="Script text" />
          <div className="bay-actions">
            <button type="button" className="btn btn-dark btn-sm" disabled={pending || !text.trim()}
              onClick={() => run(() => saveScriptVersion(cardId, text, "paste", ""), "Saved as the current script.", () => { setText(""); setWriting(false); })}>Save as current</button>
            <label className="btn btn-light btn-sm">
              <IconUpload size={15} /> Upload .txt
              <input ref={file} type="file" accept=".txt,text/plain" hidden onChange={(e) => void upload(e.target.files?.[0])} />
            </label>
            <button type="button" className="btn-text btn-text-plain" onClick={() => setWriting(false)}>Close</button>
          </div>
          <p className="pk-note">The newest script is the current one; the 3 before it stay as Old versions.</p>
        </div>
      )}

      {reading && (
        <div className="reader" role="dialog" aria-modal="true" aria-label="Script">
          <div className="reader-bar">
            <span className="card-code">{code}</span>
            <b>{reading.fileName || "Script"}{reading.id === current?.id ? " · Current" : " · Old"}</b>
            <span className="muted-sm">{scriptStats(reading.body).words.toLocaleString("en-IN")} words · {fmtDateTime(reading.createdAt)}</span>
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
