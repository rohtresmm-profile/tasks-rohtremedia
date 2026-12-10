"use client";

// Phase 5: files on a card, stored in the private R2 bucket.
//   uploadToCard     checks the file, gets a signed link, uploads straight to
//                    R2 with progress, then has the server record it
//   ThumbnailSlots   thumbnails A, B and C side by side: upload, replace,
//                    choose the one that ships (= the cover), download, remove
//   MultiFileSlot    voice-over parts (audio) and copyright screenshots (images):
//                    many files each, several picked or dropped at once
//   UploadedFileRow  one uploaded file in the Attachments section
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { finishUpload, removeFile, startUpload } from "@/app/(app)/b/file-actions";
import { setCover } from "@/app/(app)/b/card-actions";
import { canPreviewImage, checkUpload, extOf, fmtBytes, fmtDuration, SLOT_RULES, THUMB_MIN_WIDTH, type StoredFile, type UploadSlot } from "@/lib/file-rules";
import { fmtAgo } from "@/lib/format";
import { AudioPlayer } from "./audio-player";
import { IconAudio, IconCheck, IconDownload, IconExternal, IconImage, IconTrash, IconUpload } from "@/components/icons";

type Notify = (kind: "ok" | "bad", text: string) => void;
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
    <span className="fs-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Uploading">
      <i style={{ width: `${Math.max(pct, 4)}%` }} />
    </span>
  );
}

const firstFile = (list: FileList | null | undefined) => (list && list.length ? list[0] : undefined);

// ================================================================ Thumbnails A, B, C
export function ThumbnailSlots({ cardId, files, chosen, editable, notify }: {
  cardId: string; files: Partial<Record<"a" | "b" | "c", StoredFile>>; chosen: "a" | "b" | "c" | null; editable: boolean; notify: Notify;
}) {
  return (
    <div className="th-grid">
      {(["a", "b", "c"] as const).map((o) => (
        <ThumbTile key={o} cardId={cardId} option={o} file={files[o]} chosen={chosen === o} editable={editable} notify={notify} />
      ))}
    </div>
  );
}

function ThumbTile({ cardId, option, file, chosen, editable, notify }: {
  cardId: string; option: "a" | "b" | "c"; file?: StoredFile; chosen: boolean; editable: boolean; notify: Notify;
}) {
  const slot = `thumb_${option}` as UploadSlot;
  const letter = option.toUpperCase();
  const { pending, pct, upload, run } = useFileAction(notify);
  const [drop, setDrop] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const send = (f: File | undefined) => upload(cardId, slot, f, `Thumbnail ${letter} uploaded.`);
  return (
    <div
      className={`th-tile${chosen ? " is-chosen" : ""}${drop ? " is-drop" : ""}${file ? "" : " is-empty"}`}
      onDragOver={(e) => { if (editable && e.dataTransfer.types.includes("Files")) { e.preventDefault(); e.stopPropagation(); setDrop(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop(false); }}
      onDrop={(e) => { if (!editable) return; e.preventDefault(); e.stopPropagation(); setDrop(false); send(firstFile(e.dataTransfer.files)); }}
    >
      <div className="th-frame">
        {file ? (
          <a href={file.view} target="_blank" rel="noopener noreferrer" aria-label={`Open thumbnail ${letter}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={file.view} alt={`Thumbnail ${letter}`} loading="lazy" />
          </a>
        ) : editable ? (
          <label className="th-empty">
            <IconUpload size={20} />
            <b>Upload {letter}</b>
            <small>Drop here or click · JPG or PNG</small>
            <input type="file" hidden accept={SLOT_RULES[slot].accept} disabled={pending} onChange={(e) => { send(firstFile(e.target.files)); e.target.value = ""; }} />
          </label>
        ) : (
          <span className="th-empty"><IconImage size={20} /><small>No thumbnail {letter}</small></span>
        )}
        <span className="th-letter">{letter}</span>
        {chosen && <span className="th-chosen"><IconCheck size={12} /> Ships</span>}
        <Progress pct={pct} />
      </div>
      {file && (
        <div className="th-foot">
          <span className="th-meta" title={file.name}>
            {file.width && file.height ? `${file.width} × ${file.height}` : file.name} · {fmtBytes(file.bytes)}
          </span>
          <span className="th-tools">
            {editable && !chosen && (
              <button type="button" className="th-btn th-pick" disabled={pending} onClick={() => run(() => setCover(cardId, option), `Thumbnail ${letter} ships and is the cover.`)}>Choose</button>
            )}
            {editable && (
              <label className="th-btn" title="Replace">
                <IconUpload size={14} /><span className="sr-only">Replace thumbnail {letter}</span>
                <input type="file" hidden accept={SLOT_RULES[slot].accept} disabled={pending} onChange={(e) => { send(firstFile(e.target.files)); e.target.value = ""; }} />
              </label>
            )}
            <a className="th-btn" href={file.download} title="Download" aria-label={`Download thumbnail ${letter}`}><IconDownload size={14} /></a>
            {editable && (
              <button type="button" className="th-btn th-del" title="Remove" aria-label={`Remove thumbnail ${letter}`} disabled={pending} onClick={() => setConfirm(true)}><IconTrash size={14} /></button>
            )}
          </span>
        </div>
      )}
      {confirm && file && (
        <div className="att-confirm th-confirm">
          <span>Remove thumbnail {letter}?</span>
          <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={() => { setConfirm(false); run(() => removeFile(file.id), `Thumbnail ${letter} removed.`); }}>Remove</button>
          <button type="button" className="btn-text btn-text-plain" onClick={() => setConfirm(false)}>Cancel</button>
        </div>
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
  const picker = (body: React.ReactNode, cls: string) => (
    <label className={cls}>
      {body}
      <input type="file" hidden multiple accept={rule.accept} disabled={pending} onChange={(e) => { sendAll(e.target.files); e.target.value = ""; }} />
    </label>
  );
  return (
    <div
      className={`fs-slot${drop ? " is-drop" : ""}`}
      onDragOver={(e) => { if (editable && e.dataTransfer.types.includes("Files")) { e.preventDefault(); e.stopPropagation(); setDrop(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop(false); }}
      onDrop={(e) => { if (!editable) return; e.preventDefault(); e.stopPropagation(); setDrop(false); sendAll(e.dataTransfer.files); }}
    >
      {files.length > 0 && (
        <>
          <p className="fs-sum">
            {files.length} {slot === "audio" ? (files.length === 1 ? "file" : "files") : (files.length === 1 ? "screenshot" : "screenshots")}
            {total > 0 && <> · {fmtDuration(total)} in total</>}
          </p>
          <ul className="fs-list">
            {files.map((f, i) => <MultiFileRow key={f.id} file={f} part={i + 1} slot={slot} editable={editable} notify={notify} />)}
          </ul>
        </>
      )}
      {editable ? (
        picker(
          <>
            <IconUpload size={18} />
            <span>
              <b>{files.length ? more : empty}</b>
              <small>{files.length
                ? "Drop files here or click · several at once"
                : `Drop files here or click · pick several at once · ${rule.types} · up to ${Math.round(rule.maxBytes / 1048576)} MB each`}</small>
            </span>
          </>,
          `dropzone fs-drop${files.length ? " fs-drop-more" : ""}`,
        )
      ) : files.length === 0 ? (
        <p className="att-empty">Nothing uploaded yet.</p>
      ) : null}
      {now && (
        <div className="fs-queue" aria-live="polite">
          <span>Uploading {now.total > 1 ? `${now.n} of ${now.total}: ` : ""}<b>{now.name}</b></span>
          <Progress pct={now.pct} />
        </div>
      )}
    </div>
  );
}

function MultiFileRow({ file, part, slot, editable, notify }: { file: StoredFile; part: number; slot: "audio" | "copyright"; editable: boolean; notify: Notify }) {
  const { pending, run } = useFileAction(notify);
  const [confirm, setConfirm] = useState(false);
  const ext = extOf(file.name).toUpperCase().slice(0, 4) || "IMG";
  const tools = (
    <span className="fs-tools">
      <a className="icon-btn" href={file.download} title="Download" aria-label={`Download ${file.name}`}><IconDownload size={16} /></a>
      {editable && <button type="button" className="icon-btn fs-del" title="Remove" aria-label={`Remove ${file.name}`} disabled={pending} onClick={() => setConfirm(true)}><IconTrash size={16} /></button>}
    </span>
  );
  const ask = confirm && (
    <div className="att-confirm">
      <span>Remove {file.name}?</span>
      <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={() => { setConfirm(false); run(() => removeFile(file.id), `${file.name} removed.`); }}>Remove</button>
      <button type="button" className="btn-text btn-text-plain" onClick={() => setConfirm(false)}>Cancel</button>
    </div>
  );
  // Voice-over part: number and name with the tools on one line, details under it, the player across the row.
  if (slot === "audio") {
    return (
      <li className="fs-row fs-row-audio">
        <span className="fs-part" aria-label={`Part ${part}`}>{part}</span>
        <span className="fs-text">
          <b title={file.name}>{file.name}</b>
          <small>{fmtBytes(file.bytes)} · {file.by} · {fmtAgo(file.at)}</small>
        </span>
        {tools}
        <AudioPlayer src={file.view} name={file.name} duration={file.duration} />
        {ask}
      </li>
    );
  }
  return (
    <li className="fs-row">
      <a className="fs-shot" href={file.view} target="_blank" rel="noopener noreferrer" aria-label={`Open ${file.name}`}>
        {canPreviewImage(file.mime)
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={file.view} alt="" loading="lazy" />
          : <span className="fs-ext">{ext}</span>}
      </a>
      <span className="fs-text">
        <b title={file.name}>{file.name}</b>
        <small>
          {file.width && file.height ? `${file.width} × ${file.height} · ` : ""}
          {fmtBytes(file.bytes)} · {file.by} · {fmtAgo(file.at)}
        </small>
      </span>
      {tools}
      {ask}
    </li>
  );
}

// ================================================================ Attachments: uploaded files
export function UploadedFileRow({ file, editable, notify, menu }: {
  file: StoredFile; editable: boolean; notify: Notify;
  menu: (items: { label: string; onClick: () => void; danger?: boolean }[]) => React.ReactNode;
}) {
  const { pending, run } = useFileAction(notify);
  const [confirm, setConfirm] = useState(false);
  const isImage = canPreviewImage(file.mime);
  const ext = extOf(file.name).toUpperCase().slice(0, 4) || "FILE";
  const isAudio = file.mime.startsWith("audio/");
  const ago = fmtAgo(file.at);
  return (
    <li className={`att-row${isAudio ? " att-audio-row" : ""}`}>
      <a className="att-thumb" href={file.view} target="_blank" rel="noopener noreferrer" aria-label={`Open ${file.name}`}>
        {isImage
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={file.view} alt="" loading="lazy" />
          : isAudio ? <IconAudio size={18} /> : ext}
      </a>
      <span className="att-text">
        <a className="att-link" href={file.view} target="_blank" rel="noopener noreferrer" title={file.name}>{file.name}</a>
        <small>
          {file.duration ? `${fmtDuration(file.duration)} · ` : ""}{fmtBytes(file.bytes)} · {file.by} · added {ago === "Just now" ? "just now" : ago}
        </small>
        {isAudio && <AudioPlayer src={file.view} name={file.name} duration={file.duration} />}
      </span>
      <a className="icon-btn att-open" href={file.view} target="_blank" rel="noopener noreferrer" aria-label="Open in a new tab" title="Open"><IconExternal size={16} /></a>
      {menu([
        { label: "Download", onClick: () => { window.location.href = file.download; } },
        { label: "Copy file name", onClick: async () => { try { await navigator.clipboard.writeText(file.name); notify("ok", "File name copied."); } catch { notify("bad", "Could not copy."); } } },
        ...(editable ? [{ label: "Remove", danger: true, onClick: () => setConfirm(true) }] : []),
      ])}
      {confirm && (
        <div className="att-confirm">
          <span>Remove {file.name} from the card? The stored file is deleted.</span>
          <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={() => { setConfirm(false); run(() => removeFile(file.id), "File removed."); }}>Remove</button>
          <button type="button" className="btn-text btn-text-plain" onClick={() => setConfirm(false)}>Cancel</button>
        </div>
      )}
    </li>
  );
}
