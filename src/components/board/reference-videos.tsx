"use client";

// Card section "Reference videos": YouTube links only, each shown with the
// YouTube logo and the video's real title (looked up on save), so reference
// clips no longer have to be pasted into the description. Add with the box
// (paste and press Enter), edit the link or its display text, delete with Undo.
import { useState, useTransition } from "react";
import { addReferenceVideo, deleteCardLink, updateReferenceVideo } from "@/app/(app)/b/phase46-actions";
import { IconPencil, IconTrash } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { IconButton } from "@/components/ui/core/icon-button";
import { fmtDate } from "@/lib/format";
import { providerOf } from "@/lib/link-kind";
import { CardRow, LinkInput, ProviderLogo, Section, type Notify } from "./card-parts";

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
    <Section icon={<ProviderLogo url="https://www.youtube.com/" size={18} />} title="Reference videos" note={`YouTube links only${items.length ? ` · ${items.length}` : ""}`}>
      {items.length > 0 && (
        <ul className="cd-rows">
          {shown.map((it) => editing === it.id ? (
            <li key={it.id} className="cd-row-edit">
              <RefEdit item={it} busy={pending} onCancel={() => setEditing(null)}
                onSave={(u, t) => start(async () => {
                  const r = await updateReferenceVideo(it.id, u, t);
                  if (!r.ok) { notify("bad", r.error); return; }
                  setEditing(null);
                  notify("ok", "Reference video saved.");
                })} />
            </li>
          ) : (
            <CardRow key={it.id} tile={<span className="cd-tile" data-logo=""><ProviderLogo url={it.url} size={22} /></span>} name={it.title || it.url} href={it.url} meta={`YouTube · added ${fmtDate(it.createdAt)}`}
              acts={editable && (
                <>
                  <IconButton outlined label="Edit" aria-description={it.title || "reference video"} icon={<IconPencil size={16} />} onClick={() => setEditing(it.id)} />
                  <IconButton outlined label="Delete" aria-description={it.title || "reference video"} icon={<IconTrash size={16} />} disabled={pending} onClick={() => remove(it)} />
                </>
              )} />
          ))}
        </ul>
      )}
      {items.length > FIRST && <div><Button size="sm" kind="quiet" onClick={() => setMore(!more)}>{more ? "Show fewer" : `Show ${items.length - FIRST} more`}</Button></div>}

      {editable ? (
        <div className="cd-form">
          <LinkInput logo={<ProviderLogo url="https://www.youtube.com/" size={18} />} bad={Boolean(err) || notYouTube} id={`ref-add-${cardId}`} value={url}
            onChange={(e) => { setUrl(e.target.value); setErr(""); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
            placeholder="Paste a YouTube link and press Enter" aria-label="Add a reference video (YouTube link)"
            end={<Button size="md" disabled={pending || !url.trim() || notYouTube} onClick={add}>Add</Button>} />
          {notYouTube && !err && <p className="ui-error">Only YouTube links go here. Put other links in Attachments.</p>}
          {err && <p className="ui-error">{err}</p>}
        </div>
      ) : items.length === 0 ? <p className="ui-help">No reference videos yet.</p> : null}
    </Section>
  );
}

function RefEdit({ item, busy, onSave, onCancel }: { item: ReferenceVideo; busy: boolean; onSave: (url: string, title: string) => void; onCancel: () => void }) {
  const [u, setU] = useState(item.url);
  const [t, setT] = useState(item.title);
  return (
    <form className="cd-form" onSubmit={(e) => { e.preventDefault(); onSave(u, t); }}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } }}>
      <label className="ui-field"><span>YouTube link</span>
        <input className="ui-input" value={u} onChange={(e) => setU(e.target.value)} inputMode="url" spellCheck={false} autoFocus />
      </label>
      <label className="ui-field"><span>Display text (empty = the video title)</span>
        <input className="ui-input" value={t} maxLength={300} onChange={(e) => setT(e.target.value)} />
      </label>
      <div className="cd-acts">
        <Button size="sm" onClick={onCancel}>Cancel</Button>
        <Button type="submit" size="sm" kind="primary" disabled={busy || !u.trim()}>Save</Button>
      </div>
    </form>
  );
}
