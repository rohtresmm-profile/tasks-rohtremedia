"use client";

// Dubbing, inside a card over the board (owner, 2026-12-26; before that it was
// its own page). On top the form to start a dub (YouTube link or a Published
// card, languages, Dub), below it the board's dubs (search, play, download,
// delete). The button in the board bar owns the state (useDubbing), so what
// you typed stays when the card is closed, and running dubs are still checked
// every 8 seconds while the board is open.
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { AudioPlayer } from "@/components/board/audio-player";
import { IconCheck, IconDownload, IconLanguage, IconSearch, IconTrash } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { IconButton } from "@/components/ui/core/icon-button";
import { Select } from "@/components/ui/core/select";
import { Tooltip } from "@/components/ui/core/tooltip";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { deleteDub, loadDubs, refreshDubs, startDubs, type Dub, type DubSetup } from "@/app/(app)/b/dub-actions";

export type DubLang = { code: string; name: string };

const mmss = (s: number | null) => (s === null ? "—" : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);
const daysLeft = (iso: string | null) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000)) : null);

export function useDubbing(boardId: string, open: boolean) {
  const [setup, setSetup] = useState<DubSetup | null>(null);
  const [loadError, setLoadError] = useState("");
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [cardId, setCardId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);

  const reload = useCallback(async () => {
    const r = await loadDubs(boardId);
    if (r.ok) { setSetup(r.setup); setLoadError(""); } else setLoadError(r.error);
  }, [boardId]);
  useEffect(() => { if (open) void reload(); }, [open, reload]);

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

  return { boardId, setup, loadError, reload, url, setUrl, title, setTitle, cardId, setCardId, picked, setPicked };
}
type Dubbing = ReturnType<typeof useDubbing>;

export function DubbingCard({ dubbing, langs }: { dubbing: Dubbing; langs: DubLang[] }) {
  const { setup, loadError } = dubbing;
  if (loadError && !setup) return <p className="ui-error" role="alert">{loadError}</p>;
  return (
    <div className="bd-dub">
      <NewDub dubbing={dubbing} langs={langs} />
      <DubList dubbing={dubbing} />
    </div>
  );
}

function NewDub({ dubbing, langs }: { dubbing: Dubbing; langs: DubLang[] }) {
  const { boardId, setup, reload, url, setUrl, title, setTitle, cardId, setCardId, picked, setPicked } = dubbing;
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [starting, start] = useTransition();
  const published = setup?.published ?? [];
  const credits = setup?.credits ? setup.credits.limit - setup.credits.used : null;

  const pickCard = (id: string) => {
    const c = published.find((p) => p.id === id);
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
    if (r.started) setPicked([]);
    await reload();
  });

  return (
    <section className="bd-dub-new" aria-label="New dub">
      <div className="bd-dub-source">
        <label className="ui-field">
          <span>YouTube link</span>
          <input className="ui-input" value={url} onChange={(e) => { setUrl(e.target.value); setCardId(null); }} data-autofocus=""
            placeholder="https://www.youtube.com/watch?v=…" inputMode="url" autoComplete="off" spellCheck={false} />
        </label>
        <div className="ui-field">
          <span>Or a Published card</span>
          <Select ariaLabel="Pick a Published card" value={cardId ?? ""} onChange={pickCard} disabled={published.length === 0}
            placeholder={!setup || published.length ? "Pick a card…" : "No Published cards yet"}
            options={published.map((c) => ({ value: c.id, label: c.title, hint: c.code }))} />
        </div>
        <label className="ui-field bd-dub-title">
          <span>Name</span>
          <input className="ui-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="The video's title (shown in the list below)" maxLength={200} />
        </label>
      </div>
      <div className="ui-field">
        <span>Languages <small>{picked.length ? `${picked.length} picked` : "pick one or more"}</small></span>
        <div className="bd-dub-langs" role="group" aria-label="Languages">
          {langs.map((l) => {
            const on = picked.includes(l.code);
            return (
              <button key={l.code} type="button" className="bd-dub-lang" aria-pressed={on} onClick={() => toggle(l.code)}>
                {on && <IconCheck size={14} />}{l.name}
              </button>
            );
          })}
        </div>
      </div>
      {msg && <p className={msg.ok ? "bd-dub-ok" : "ui-error"} role="status">{msg.text}</p>}
      <div className="bd-dub-go">
        <p className="ui-help">
          {!setup ? "Checking your ElevenLabs credits…"
            : setup.canDub
              ? <>{credits !== null ? `${credits.toLocaleString("en-IN")} ElevenLabs credits left this month. ` : ""}Dubbing uses credits for every minute of video, per language. Free ElevenLabs plans add a watermark.</>
              : setup.why}
        </p>
        <Button kind="primary" icon={<IconLanguage size={16} />} loading={starting} disabled={!setup?.canDub || !url.trim() || picked.length === 0} onClick={dub}>
          {picked.length > 1 ? `Dub into ${picked.length} languages` : "Dub"}
        </Button>
      </div>
    </section>
  );
}

function DubList({ dubbing: { setup, reload } }: { dubbing: Dubbing }) {
  const [q, setQ] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [deleting, start] = useTransition();
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (setup?.dubs ?? []).filter((d) => !n || d.title.toLowerCase().includes(n) || d.langName.toLowerCase().includes(n));
  }, [setup, q]);

  const remove = (id: string) => start(async () => {
    setError("");
    const r = await deleteDub(id);
    setConfirm(null);
    if (!r.ok) setError(r.error);
    await reload();
  });

  return (
    <section className="bd-dub-list" aria-label="Dubs on this board">
      <div className="bd-dub-tools">
        <h3>Dubs on this board{setup ? <small>{setup.dubs.length}</small> : null}</h3>
        <label className="bd-dub-search">
          <IconSearch size={16} />
          <input className="ui-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your dubs…" aria-label="Search dubs" />
        </label>
      </div>
      {error && <p className="ui-error" role="alert">{error}</p>}
      {!setup ? <SkeletonRows rows={3} label="Loading dubs" />
        : shown.length === 0 ? <p className="bd-dub-empty">{setup.dubs.length ? "No dub matches your search." : "No dubs yet. Start one above."}</p>
        : (
          <div className="bd-dub-table" role="table" aria-label="Dubs">
            <div className="bd-dub-row bd-dub-headrow" role="row">
              <span role="columnheader">Name</span><span role="columnheader">Language</span><span role="columnheader">Length</span><span role="columnheader">Status</span><span className="bd-dub-audio" role="columnheader">Audio</span><span aria-hidden="true" />
            </div>
            {shown.map((d) => (
              <DubRow key={d.id} d={d} confirming={confirm === d.id} busy={deleting}
                onDelete={() => setConfirm(d.id)} onCancel={() => setConfirm(null)} onConfirm={() => remove(d.id)} />
            ))}
          </div>
        )}
    </section>
  );
}

function DubRow({ d, confirming, onDelete, onCancel, onConfirm, busy }: {
  d: Dub; confirming: boolean; busy: boolean;
  onDelete: () => void; onCancel: () => void; onConfirm: () => void;
}) {
  const left = daysLeft(d.expiresAt);
  return (
    <div className="bd-dub-item" role="rowgroup">
      <div className="bd-dub-row" role="row">
        <span className="bd-dub-name" role="cell">
          <b title={d.title}>{d.title}</b>
          <small>{d.by ? `${d.by} · ` : ""}<time dateTime={d.createdAt} title={fmtDateTime(d.createdAt)}>{fmtAgo(d.createdAt)}</time>{d.watermark ? " · with watermark" : ""}</small>
        </span>
        <span role="cell">{d.langName}</span>
        <span className="bd-dub-len" role="cell">{mmss(d.duration)}</span>
        <span role="cell">
          {d.status === "dubbing" && <span className="status status-wait bd-dub-live">Dubbing…</span>}
          {d.status === "ready" && <span className="status status-ok" title={d.expiresAt ? `Deleted on ${fmtDateTime(d.expiresAt)}` : undefined}>Ready{left !== null ? ` · ${left} ${left === 1 ? "day" : "days"} left` : ""}</span>}
          {d.status === "failed" && <span className="status status-bad" title={d.error ?? undefined}>Failed</span>}
        </span>
        <div className="bd-dub-audio" role="cell">
          {d.status === "failed" && d.error && <p className="ui-error">{d.error}</p>}
          {d.status === "ready" && <AudioPlayer src={`/api/dubs/${d.id}`} name={`${d.title} (${d.langName})`} duration={d.duration} />}
        </div>
        <span className="bd-dub-acts" role="cell">
          {d.status === "ready" && (
            <Tooltip label="Download" isName>
              <a className="ui-icon-btn" data-size="sm" href={`/api/dubs/${d.id}?download=1`} aria-label={`Download ${d.langName} dub`}><IconDownload size={16} /></a>
            </Tooltip>
          )}
          <IconButton label={`Delete ${d.langName} dub`} icon={<IconTrash size={16} />} onClick={onDelete} />
        </span>
      </div>
      {confirming && (
        <div className="bd-dub-confirm" role="alert">
          <span>Delete the {d.langName} dub of “{d.title}”? Its audio file is removed for good.</span>
          <Button size="sm" disabled={busy} onClick={onCancel}>Cancel</Button>
          <Button size="sm" kind="danger" loading={busy} onClick={onConfirm}>Delete</Button>
        </div>
      )}
    </div>
  );
}
