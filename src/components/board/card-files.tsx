"use client";

// Phase 5: files on a card, stored in the private R2 bucket.
//   uploadToCard     checks the file, gets a signed link, uploads straight to
//                    R2 with progress, then has the server record it
//   ThumbTile        one thumbnail (A, B or C) in the A/B test: upload,
//                    replace, choose the pair that ships, download, remove
//   MultiFileSlot    voice-over parts (audio) and copyright screenshots (images):
//                    many files each, several picked or dropped at once
//   UploadedFileRow  one uploaded file in the Attachments section
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setCover } from "@/app/(app)/b/card-actions";
import { finishUpload, removeFile, startUpload } from "@/app/(app)/b/file-actions";
import { IconAudio, IconCheck, IconDownload, IconExternal, IconImage, IconReplace, IconTrash, IconUpload } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { IconButton, IconLink } from "@/components/ui/core/icon-button";
import { Tooltip } from "@/components/ui/core/tooltip";
import { canPreviewImage, checkUpload, extOf, fmtBytes, fmtDuration, SLOT_RULES, THUMB_MIN_WIDTH, type StoredFile, type UploadSlot } from "@/lib/file-rules";
import { fmtAgo } from "@/lib/format";
import { AudioPlayer } from "./audio-player";
import { Ask, CardRow, RowMenu, type Notify } from "./card-parts";

type Result = { ok: true } | { ok: false; error: string };

async function imageSize(file: File): Promise<{ width: number; height: number } | null> {
  try {
    const bmp = await createImageBitmap(file);
    const out = { width: bmp.width, height: bmp.height };
    bmp.close();
    return out;
  } catch { return null; }
}

async function audioLength(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    const done = (v: number | null) => { URL.revokeObjectURL(url); resolve(v); };
    a.preload = "metadata";
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : null);
    a.onerror = () => done(null);
    a.src = url;
  });
}

function put(url: string, file: File, mime: string, onProgress?: (pct: number) => void): Promise<Result> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", mime);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300 ? { ok: true } : { ok: false, error: `The upload failed (storage said ${xhr.status}). Please try again.` });
    xhr.onerror = () => resolve({ ok: false, error: "The upload was blocked. Check the bucket's CORS setting (docs/setup.md, step 6) and your connection." });
    xhr.send(file);
  });
}

/** Uploads one file into a slot of a card. */
export async function uploadToCard(cardId: string, slot: UploadSlot, file: File, onProgress?: (pct: number) => void): Promise<Result> {
  const fit = checkUpload(slot, file.name, file.type, file.size);
  if (!fit.ok) return fit;
  const meta: { width?: number | null; height?: number | null; duration?: number | null } = {};
  if (fit.mime.startsWith("image/")) {
    const size = await imageSize(file);
    if (size) { meta.width = size.width; meta.height = size.height; }
    if (slot.startsWith("thumb_") && size && size.width < THUMB_MIN_WIDTH) {
      return { ok: false, error: `${file.name} is ${size.width} px wide. YouTube thumbnails need at least ${THUMB_MIN_WIDTH} px.` };
    }
  }
  if (fit.mime.startsWith("audio/")) meta.duration = await audioLength(file);
  const start = await startUpload(cardId, slot, file.name, file.type, file.size);
  if (!start.ok) return start;
  const sent = await put(start.url, file, start.mime, onProgress);
  if (!sent.ok) return sent;
  return finishUpload(cardId, slot, start.key, file.name, meta);
}

function useFileAction(notify: Notify) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [pct, setPct] = useState<number | null>(null);
  const upload = (cardId: string, slot: UploadSlot, file: File | undefined, okText: string) => {
    if (!file) return;
    setPct(0);
    start(async () => {
      const r = await uploadToCard(cardId, slot, file, setPct);
      setPct(null);
      if (!r.ok) { notify("bad", r.error); router.refresh(); } else notify("ok", okText);
    });
  };
  const run = (fn: () => Promise<Result>, okText: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) { notify("bad", r.error); router.refresh(); } else notify("ok", okText);
    });
  return { pending, pct, upload, run };
}

function Progress({ pct }: { pct: number | null }) {
  if (pct === null) return null;
  return (
    <span className="cd-upload-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Uploading">
      <i style={{ width: `${Math.max(pct, 4)}%` }} />
    </span>
  );
}

const firstFile = (list: FileList | null | undefined) => (list && list.length ? list[0] : undefined);

// ================================================================ Thumbnail A, B or C (used by the A/B test rows)
export function ThumbTile({ cardId, option, file, chosen, editable, notify, choose, chooseText }: {
  cardId: string; option: "a" | "b" | "c"; file?: StoredFile; chosen: boolean; editable: boolean; notify: Notify;
  choose?: () => Promise<Result>; chooseText?: string;
}) {
  const slot = `thumb_${option}` as UploadSlot;
  const letter = option.toUpperCase();
  const { pending, pct, upload, run } = useFileAction(notify);
  const [drop, setDrop] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const send = (f: File | undefined) => upload(cardId, slot, f, `Thumbnail ${letter} uploaded.`);
  const input = <input type="file" className="sr-only" accept={SLOT_RULES[slot].accept} disabled={pending} onChange={(e) => { send(firstFile(e.target.files)); e.target.value = ""; }} />;
  return (
    <div
      className="cd-thumb-box"
      data-drop={drop || undefined}
      onDragOver={(e) => { if (editable && e.dataTransfer.types.includes("Files")) { e.preventDefault(); e.stopPropagation(); setDrop(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop(false); }}
      onDrop={(e) => { if (!editable) return; e.preventDefault(); e.stopPropagation(); setDrop(false); send(firstFile(e.dataTransfer.files)); }}
    >
      <div className="cd-thumb">
        {file ? (
          <a href={file.view} target="_blank" rel="noopener noreferrer" aria-label={`Open thumbnail ${letter}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={file.view} alt={`Thumbnail ${letter}`} loading="lazy" />
          </a>
        ) : editable ? (
          <label className="cd-thumb-add">
            <IconUpload size={20} />
            <b>Upload {letter}</b>
            <small>Drop here or click · JPG or PNG</small>
            {input}
          </label>
        ) : (
          <span className="cd-thumb-add" data-static=""><IconImage size={20} /><small>No thumbnail {letter}</small></span>
        )}
        <span className="cd-letter">{letter}</span>
        {chosen && <span className="cd-ships"><IconCheck size={12} /> Ships</span>}
        <Progress pct={pct} />
      </div>
      {file && !confirm && (
        <div className="cd-thumb-foot">
          <small title={file.name}>{file.width && file.height ? `${file.width} × ${file.height}` : file.name} · {fmtBytes(file.bytes)}</small>
          {editable && !chosen && (
            <Button size="sm" disabled={pending} onClick={() => run(choose ?? (() => setCover(cardId, option)), chooseText ?? `Thumbnail ${letter} ships and is the cover.`)}>Choose</Button>
          )}
          {editable && (
            <Tooltip label="Replace"><label className="ui-icon-btn" data-size="sm" data-outlined=""><IconReplace size={16} /><span className="sr-only">Replace thumbnail {letter}</span>{input}</label></Tooltip>
          )}
          <IconLink outlined label="Download" name={`Download thumbnail ${letter}`} href={file.download} icon={<IconDownload size={16} />} />
          {editable && <IconButton outlined label="Remove" aria-description={`Thumbnail ${letter}`} icon={<IconTrash size={16} />} disabled={pending} onClick={() => setConfirm(true)} />}
        </div>
      )}
      {confirm && file && (
        <Ask yes="Remove" busy={pending} onNo={() => setConfirm(false)} onYes={() => { setConfirm(false); run(() => removeFile(file.id), `Thumbnail ${letter} removed.`); }}>Remove thumbnail {letter}?</Ask>
      )}
    </div>
  );
}

// ================================================================ Voice-over parts and copyright screenshots (many files)
export function MultiFileSlot({ cardId, slot, files, editable, notify, empty, more }: {
  cardId: string; slot: "audio" | "copyright"; files: StoredFile[]; editable: boolean; notify: Notify; empty: string; more: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [drop, setDrop] = useState(false);
  const [now, setNow] = useState<{ name: string; n: number; total: number; pct: number } | null>(null);
  const rule = SLOT_RULES[slot];
  const sendAll = (list: FileList | null | undefined) => {
    const picked = Array.from(list ?? []);
    if (!picked.length || pending) return;
    start(async () => {
      let done = 0;
      for (let i = 0; i < picked.length; i++) {
        const f = picked[i];
        setNow({ name: f.name, n: i + 1, total: picked.length, pct: 0 });
        const r = await uploadToCard(cardId, slot, f, (pct) => setNow({ name: f.name, n: i + 1, total: picked.length, pct }));
        if (r.ok) done++;
        else notify("bad", r.error);
      }
      setNow(null);
      router.refresh();
      if (done) notify("ok", done === 1 ? `${rule.label} uploaded.` : `${done} files uploaded.`);
    });
  };
  const total = slot === "audio" ? files.reduce((t, f) => t + (f.duration ?? 0), 0) : 0;
  return (
    <div
      className="cd-group"
      onDragOver={(e) => { if (editable && e.dataTransfer.types.includes("Files")) { e.preventDefault(); e.stopPropagation(); setDrop(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop(false); }}
      onDrop={(e) => { if (!editable) return; e.preventDefault(); e.stopPropagation(); setDrop(false); sendAll(e.dataTransfer.files); }}
    >
      {files.length > 0 && (
        <>
          <h4>
            {files.length} {slot === "audio" ? (files.length === 1 ? "file" : "files") : (files.length === 1 ? "screenshot" : "screenshots")}
            {total > 0 && <> · {fmtDuration(total)} in total</>}
          </h4>
          <ul className="cd-rows">
            {files.map((f, i) => <MultiFileRow key={f.id} file={f} part={i + 1} slot={slot} editable={editable} notify={notify} />)}
          </ul>
        </>
      )}
      {editable ? (
        <label className="cd-dropzone" data-drop={drop || undefined}>
          <IconUpload size={18} />
          <span>
            <b>{files.length ? more : empty}</b>
            <small>{files.length
              ? "Drop files here or click · several at once"
              : `Drop files here or click · pick several at once · ${rule.types} · up to ${Math.round(rule.maxBytes / 1048576)} MB each`}</small>
          </span>
          <input type="file" className="sr-only" multiple accept={rule.accept} disabled={pending} onChange={(e) => { sendAll(e.target.files); e.target.value = ""; }} />
        </label>
      ) : files.length === 0 ? (
        <p className="ui-help">Nothing uploaded yet.</p>
      ) : null}
      {now && (
        <div className="cd-uploading" aria-live="polite">
          <span>Uploading {now.total > 1 ? `${now.n} of ${now.total}: ` : ""}<b>{now.name}</b></span>
          <Progress pct={now.pct} />
        </div>
      )}
    </div>
  );
}

/** The square at the start of a file's row: the picture itself, or its type. */
function FileTile({ file }: { file: StoredFile }) {
  return (
    <a className="cd-tile" href={file.view} target="_blank" rel="noopener noreferrer" aria-label={`Open ${file.name}`}>
      {canPreviewImage(file.mime)
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={file.view} alt="" loading="lazy" />
        : file.mime.startsWith("audio/") ? <IconAudio size={18} /> : extOf(file.name).toUpperCase().slice(0, 4) || "FILE"}
    </a>
  );
}

function MultiFileRow({ file, part, slot, editable, notify }: { file: StoredFile; part: number; slot: "audio" | "copyright"; editable: boolean; notify: Notify }) {
  const { pending, run } = useFileAction(notify);
  const [confirm, setConfirm] = useState(false);
  const audio = slot === "audio";
  return (
    <CardRow tile={audio ? <span className="cd-tile" aria-label={`Part ${part}`}>{part}</span> : <FileTile file={file} />} name={file.name}
      meta={`${!audio && file.width && file.height ? `${file.width} × ${file.height} · ` : ""}${fmtBytes(file.bytes)} · ${file.by} · ${fmtAgo(file.at)}`}
      acts={<>
        <IconLink outlined label="Download" name={`Download ${file.name}`} href={file.download} icon={<IconDownload size={16} />} />
        {editable && <IconButton outlined label="Remove" aria-description={file.name} icon={<IconTrash size={16} />} disabled={pending} onClick={() => setConfirm(true)} />}
      </>}>
      {audio && <AudioPlayer src={file.view} name={file.name} duration={file.duration} />}
      {confirm && (
        <Ask yes="Remove" busy={pending} onNo={() => setConfirm(false)} onYes={() => { setConfirm(false); run(() => removeFile(file.id), `${file.name} removed.`); }}>Remove {file.name}?</Ask>
      )}
    </CardRow>
  );
}

// ================================================================ Attachments: uploaded files
export function UploadedFileRow({ file, editable, notify }: { file: StoredFile; editable: boolean; notify: Notify }) {
  const { pending, run } = useFileAction(notify);
  const [confirm, setConfirm] = useState(false);
  const ago = fmtAgo(file.at);
  return (
    <CardRow tile={<FileTile file={file} />} name={file.name} href={file.view}
      meta={`${file.duration ? `${fmtDuration(file.duration)} · ` : ""}${fmtBytes(file.bytes)} · ${file.by} · added ${ago === "Just now" ? "just now" : ago}`}
      acts={<>
        <IconLink outlined label="Open" name={`Open ${file.name}`} href={file.view} target="_blank" rel="noopener noreferrer" icon={<IconExternal size={16} />} />
        <RowMenu label={`Actions for ${file.name}`} items={[
          { label: "Download", onSelect: () => { window.location.href = file.download; } },
          { label: "Copy file name", onSelect: () => void (async () => { try { await navigator.clipboard.writeText(file.name); notify("ok", "File name copied."); } catch { notify("bad", "Could not copy."); } })() },
          ...(editable ? [{ label: "Remove", danger: true, onSelect: () => setConfirm(true) }] : []),
        ]} />
      </>}>
      {file.mime.startsWith("audio/") && <AudioPlayer src={file.view} name={file.name} duration={file.duration} />}
      {confirm && (
        <Ask yes="Remove" busy={pending} onNo={() => setConfirm(false)} onYes={() => { setConfirm(false); run(() => removeFile(file.id), "File removed."); }}>Remove {file.name} from the card? The stored file is deleted.</Ask>
      )}
    </CardRow>
  );
}
