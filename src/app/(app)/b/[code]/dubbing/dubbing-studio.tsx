"use client";

// The board's Dubbing page (2026-12-25), laid out like ElevenLabs' Dubbing:
// a box to start a dub (YouTube link or a Published card, languages, Dub)
// and the board's dubs below (search, language, length, status, play,
// download, delete). While a dub runs the page checks every 8 seconds.
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { Select } from "@/components/ui/select";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { IconCheck, IconDownload, IconLanguage, IconPause, IconPlay, IconSearch, IconTrash } from "@/components/icons";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { deleteDub, loadDubs, refreshDubs, startDubs, type Dub, type DubSetup } from "@/app/(app)/b/dub-actions";

const mmss = (s: number | null) => (s === null ? "—" : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);
const daysLeft = (iso: string | null) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000)) : null);

export function DubbingStudio({ boardId, langs }: { boardId: string; langs: { code: string; name: string }[] }) {
  const [setup, setSetup] = useState<DubSetup | null>(null);
  const [loadError, setLoadError] = useState("");
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [cardId, setCardId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [q, setQ] = useState("");
  const [playing, setPlaying] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const reload = useCallback(async () => {
    const r = await loadDubs(boardId);
    if (r.ok) { setSetup(r.setup); setLoadError(""); } else setLoadError(r.error);
  }, [boardId]);
  useEffect(() => { void reload(); }, [reload]);

  // While anything is dubbing: ask the server to check ElevenLabs, then reload.
  const running = setup?.dubs.some((d) => d.status === "dubbing") ?? false;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(async () => {
      const r = await refreshDubs(boardId);
      if (r.ok && r.changed) await reload();
    }, 8000);
    return () => window.clearInterval(id);
  }, [running, boardId, reload]);

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (setup?.dubs ?? []).filter((d) => !n || d.title.toLowerCase().includes(n) || d.langName.toLowerCase().includes(n));
  }, [setup, q]);

  const pickCard = (id: string) => {
    const c = setup?.published.find((p) => p.id === id);
    if (!c) return;
    setCardId(c.id); setUrl(c.url); setTitle(c.title);
  };
  const toggle = (code: string) => setPicked((all) => (all.includes(code) ? all.filter((c) => c !== code) : [...all, code]));

  const dub = () => start(async () => {
    setMsg(null);
    const r = await startDubs(boardId, { url, title, cardId, langs: picked });
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    const parts = [r.started ? `${r.started} ${r.started === 1 ? "dub" : "dubs"} started. You get a notification when each one is ready.` : ""];
    if (r.failed.length) parts.push(`Not started: ${r.failed.join("; ")}`);
    setMsg({ ok: r.failed.length === 0, text: parts.filter(Boolean).join(" ") });
    if (r.started) { setPicked([]); }
    await reload();
  });

  if (loadError) return <p className="field-error" role="alert">{loadError}</p>;
  if (!setup) return <SkeletonRows rows={4} label="Loading dubs" />;

  const credits = setup.credits ? setup.credits.limit - setup.credits.used : null;

  return (
    <div className="db-body">
      <section className="db-new" aria-label="New dub">
        <div className="db-source">
          <label className="db-field db-grow">
            <span>YouTube link</span>
            <input value={url} onChange={(e) => { setUrl(e.target.value); setCardId(null); }} placeholder="https://www.youtube.com/watch?v=…" inputMode="url" autoComplete="off" spellCheck={false} />
          </label>
          {setup.published.length > 0 && (
            <div className="db-field db-card">
              <span>Or a Published card</span>
              <Select ariaLabel="Pick a Published card" value={cardId ?? ""} placeholder="Pick a card…" onChange={pickCard}
                options={setup.published.map((c) => ({ value: c.id, label: c.title, hint: c.code }))} />
            </div>
          )}
        </div>
        <label className="db-field">
          <span>Name</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="The video's title (shown in the list below)" maxLength={200} />
        </label>
        <div className="db-field">
          <span>Languages <small>{picked.length ? `${picked.length} picked` : "pick one or more"}</small></span>
          <div className="db-langs" role="group" aria-label="Languages">
            {langs.map((l) => {
              const on = picked.includes(l.code);
              return (
                <button key={l.code} type="button" className={`db-lang${on ? " is-on" : ""}`} aria-pressed={on} onClick={() => toggle(l.code)}>
                  {on && <IconCheck size={13} />}{l.name}
                </button>
              );
            })}
          </div>
        </div>
        {msg && <p className={msg.ok ? "flash flash-ok" : "field-error"} role="status">{msg.text}</p>}
        <footer className="db-foot">
          <p className="db-note">
            {setup.canDub
              ? <>{credits !== null ? `${credits.toLocaleString("en-IN")} ElevenLabs credits left this month. ` : ""}Dubbing uses credits for every minute of video, per language. Free ElevenLabs plans add a watermark.</>
              : setup.why}
          </p>
          <button type="button" className="btn btn-primary" data-magnetic disabled={pending || !setup.canDub || !url.trim() || picked.length === 0} onClick={dub}>
            <IconLanguage size={16} /> {picked.length > 1 ? `Dub into ${picked.length} languages` : "Dub"}
          </button>
        </footer>
      </section>

      <section className="db-list" aria-label="Dubs on this board">
        <div className="db-tools">
          <label className="db-search">
            <IconSearch size={15} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your dubs…" aria-label="Search dubs" />
          </label>
          <span className="db-count">{setup.dubs.length} {setup.dubs.length === 1 ? "dub" : "dubs"}</span>
        </div>
        {shown.length === 0 ? (
          <p className="db-empty">{setup.dubs.length ? "No dub matches your search." : "No dubs yet. Start one above."}</p>
        ) : (
          <div className="db-table" role="table" aria-label="Dubs">
            <div className="db-row db-headrow" role="row">
              <span role="columnheader">Name</span><span role="columnheader">Language</span><span role="columnheader">Length</span><span role="columnheader">Status</span><span aria-hidden="true" />
            </div>
            {shown.map((d) => (
              <DubRow key={d.id} d={d} playing={playing === d.id} confirming={confirm === d.id}
                onPlay={() => setPlaying(playing === d.id ? null : d.id)}
                onDelete={() => setConfirm(d.id)} onCancel={() => setConfirm(null)}
                onConfirm={() => start(async () => {
                  const r = await deleteDub(d.id);
                  setConfirm(null);
                  if (!r.ok) setMsg({ ok: false, text: r.error });
                  await reload();
                })} busy={pending} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function DubRow({ d, playing, confirming, onPlay, onDelete, onCancel, onConfirm, busy }: {
  d: Dub; playing: boolean; confirming: boolean; busy: boolean;
  onPlay: () => void; onDelete: () => void; onCancel: () => void; onConfirm: () => void;
}) {
  const left = daysLeft(d.expiresAt);
  return (
    <div className="db-item" role="row">
      <div className="db-row">
        <span className="db-name" role="cell">
          <b>{d.title}</b>
          <small>{d.by ? `${d.by} · ` : ""}<time dateTime={d.createdAt} title={fmtDateTime(d.createdAt)}>{fmtAgo(d.createdAt)}</time>{d.watermark ? " · with watermark" : ""}</small>
        </span>
        <span role="cell"><span className="db-pill">{d.langName}</span></span>
        <span className="db-len" role="cell">{mmss(d.duration)}</span>
        <span role="cell">
          {d.status === "dubbing" && <span className="status status-wait db-live">Dubbing…</span>}
          {d.status === "ready" && <span className="status status-ok" title={d.expiresAt ? `Deleted on ${fmtDateTime(d.expiresAt)}` : undefined}>Ready{left !== null ? ` · ${left} ${left === 1 ? "day" : "days"} left` : ""}</span>}
          {d.status === "failed" && <span className="status status-bad" title={d.error ?? undefined}>Failed</span>}
        </span>
        <span className="db-acts" role="cell">
          {d.status === "ready" && (
            <>
              <button type="button" className="icon-btn" aria-label={playing ? `Stop ${d.langName} dub` : `Play ${d.langName} dub`} title={playing ? "Stop" : "Play"} onClick={onPlay}>
                {playing ? <IconPause size={16} /> : <IconPlay size={16} />}
              </button>
              <a className="icon-btn" href={`/api/dubs/${d.id}?download=1`} aria-label={`Download ${d.langName} dub`} title="Download"><IconDownload size={16} /></a>
            </>
          )}
          <button type="button" className="icon-btn" aria-label={`Delete ${d.langName} dub`} title="Delete" onClick={onDelete}><IconTrash size={16} /></button>
        </span>
      </div>
      {d.status === "failed" && d.error && <p className="db-error">{d.error}</p>}
      {playing && d.status === "ready" && <audio className="db-audio" src={`/api/dubs/${d.id}`} controls autoPlay />}
      {confirming && (
        <div className="db-confirm" role="alert">
          <span>Delete the {d.langName} dub of “{d.title}”? Its audio file is removed for good.</span>
          <button type="button" className="btn btn-light btn-sm" disabled={busy} onClick={onCancel}>Cancel</button>
          <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={onConfirm}>Delete</button>
        </div>
      )}
    </div>
  );
}
