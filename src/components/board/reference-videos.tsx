"use client";

// Card section "Reference videos": YouTube links only, each shown with the
// YouTube logo and the video's real title (looked up on save), so reference
// clips no longer have to be pasted into the description. Add with the box
// (paste and press Enter), edit the link or its display text, delete with Undo.
import { useState, useTransition } from "react";
import { addReferenceVideo, deleteCardLink, updateReferenceVideo } from "@/app/(app)/b/phase46-actions";
import { IconPencil, IconTrash } from "@/components/icons";
import { providerOf } from "@/lib/link-kind";
import { fmtDate } from "@/lib/format";
import { ProviderLogo, type Notify } from "./card-sections";

export type ReferenceVideo = { id: string; title: string; url: string; createdAt: string };

const FIRST = 5;

export function ReferenceVideos({ cardId, items, editable, notify }: {
  cardId: string; items: ReferenceVideo[]; editable: boolean; notify: Notify;
}) {
  const [pending, start] = useTransition();
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  const [more, setMore] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const shown = more ? items : items.slice(0, FIRST);
  const notYouTube = url.trim().length > 8 && /^https?:\/\//i.test(url.trim()) && providerOf(url.trim()) !== "youtube";

  const add = () => {
    const v = url.trim();
    if (!v) return;
    setErr("");
    start(async () => {
      const r = await addReferenceVideo(cardId, v);
      if (!r.ok) { setErr(r.error); return; }
      setUrl("");
      notify("ok", "Reference video added.");
    });
  };
  const remove = (it: ReferenceVideo) => start(async () => {
    const r = await deleteCardLink(it.id);
    if (!r.ok) { notify("bad", r.error); return; }
    notify("ok", "Reference video removed.", () => start(async () => { await addReferenceVideo(cardId, it.url, it.title); }));
  });

  return (
    <section className="bay ref-bay" aria-labelledby="ref-title">
      <header className="bay-head">
        <span className="bay-icon"><ProviderLogo url="https://www.youtube.com/" size={18} /></span>
        <h3 id="ref-title">Reference videos</h3>
        <span className="bay-note">YouTube links only{items.length ? ` · ${items.length}` : ""}</span>
      </header>

      {items.length > 0 && (
        <ul className="ref-list">
          {shown.map((it) => (
            <li key={it.id} className="ref-row">
              {editing === it.id ? (
                <RefEdit item={it} busy={pending} onCancel={() => setEditing(null)}
                  onSave={(u, t) => start(async () => {
                    const r = await updateReferenceVideo(it.id, u, t);
                    if (!r.ok) { notify("bad", r.error); return; }
                    setEditing(null);
                    notify("ok", "Reference video saved.");
                  })} />
              ) : (
                <>
                  <ProviderLogo url={it.url} size={22} />
                  <div className="ref-main">
                    <a className="ref-title" href={it.url} target="_blank" rel="noopener noreferrer" title={it.url}>{it.title || it.url}</a>
                    <span className="ref-meta">YouTube · added {fmtDate(it.createdAt)}</span>
                  </div>
                  {editable && (
                    <span className="ref-tools">
                      <button type="button" className="icon-btn" aria-label={`Edit ${it.title || "reference video"}`} title="Edit" onClick={() => setEditing(it.id)}><IconPencil size={15} /></button>
                      <button type="button" className="icon-btn" aria-label={`Delete ${it.title || "reference video"}`} title="Delete" disabled={pending} onClick={() => remove(it)}><IconTrash size={15} /></button>
                    </span>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {items.length > FIRST && (
        <button type="button" className="btn btn-light btn-sm ref-more" onClick={() => setMore(!more)}>
          {more ? "Show fewer" : `Show ${items.length - FIRST} more`}
        </button>
      )}

      {editable ? (
        <div className="ref-add">
          <div className={`link-input${err || notYouTube ? " is-bad" : ""}`}>
            <ProviderLogo url="https://www.youtube.com/" size={16} />
            <input
              id={`ref-add-${cardId}`}
              value={url}
              onChange={(e) => { setUrl(e.target.value); setErr(""); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
              placeholder="Paste a YouTube link and press Enter"
              aria-label="Add a reference video (YouTube link)"
              inputMode="url"
              spellCheck={false}
            />
            <button type="button" className={`btn btn-sm ref-add-btn ${url.trim() && !notYouTube ? "btn-primary" : "btn-light"}`} disabled={pending || !url.trim() || notYouTube} onClick={add}>
              {pending ? "Adding…" : "Add"}
            </button>
          </div>
          {notYouTube && !err && <p className="field-msg">Only YouTube links go here. Put other links in Attachments.</p>}
          {err && <p className="field-msg">{err}</p>}
        </div>
      ) : items.length === 0 ? <p className="muted-sm">No reference videos yet.</p> : null}
    </section>
  );
}

function RefEdit({ item, busy, onSave, onCancel }: { item: ReferenceVideo; busy: boolean; onSave: (url: string, title: string) => void; onCancel: () => void }) {
  const [u, setU] = useState(item.url);
  const [t, setT] = useState(item.title);
  return (
    <form className="ref-edit" onSubmit={(e) => { e.preventDefault(); onSave(u, t); }}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } }}>
      <label className="lp-field"><span>YouTube link</span>
        <input className="pk-search" value={u} onChange={(e) => setU(e.target.value)} inputMode="url" spellCheck={false} autoFocus />
      </label>
      <label className="lp-field"><span>Display text (empty = the video title)</span>
        <input className="pk-search" value={t} maxLength={300} onChange={(e) => setT(e.target.value)} />
      </label>
      <div className="bay-actions">
        <button type="submit" className="btn btn-dark btn-sm" disabled={busy || !u.trim()}>Save</button>
        <button type="button" className="btn-text btn-text-plain" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
