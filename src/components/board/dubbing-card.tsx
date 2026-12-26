"use client";

// Dubbing, inside a card over the board (owner, 2026-12-26; before that it was
// its own page). Left the form to start a dub (YouTube link or a Published
// card, languages, Dub), right the board's dubs (search, play, download,
// delete); on narrow windows they stack. The button in the board bar owns the state (useDubbing), so what
// you typed stays when the card is closed, and running dubs are still checked
// every 8 seconds while the board is open.
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { AudioPlayer } from "@/components/board/audio-player";
import { IconCheck, IconDownload, IconLanguage, IconSearch, IconTrash } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { IconButton, IconLink } from "@/components/ui/core/icon-button";
import { Select } from "@/components/ui/core/select";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { deleteDub, loadDubs, refreshDubs, startDubs, type Dub, type DubSetup } from "@/app/(app)/b/dub-actions";

export type DubLang = { code: string; name: string };

const mmss = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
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

  // While anything is dubbing: ask the server to check ElevenLabs, and reload when a dub
  // finished (here or in the background). Closing the board does not stop a dub.
  const running = setup?.dubs.filter((d) => d.status === "dubbing").length ?? 0;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(async () => {
      const r = await refreshDubs(boardId);
      if (r.ok && r.running !== running) await reload();
    }, 8000);
    return () => window.clearInterval(id);
  }, [running, boardId, reload]);

  return { boardId, setup, loadError, reload, url, setUrl, title, setTitle, cardId, setCardId, picked, setPicked };
}
type Dubbing = ReturnType<typeof useDubbing>;

export function DubbingCard({ dubbing, langs }: { dubbing: Dubbing; langs: DubLang[] }) {
  const { setup, loadError } = dubbing;
  if (loadError && !setup) return <p className="ui-error bd-dub-fail" role="alert">{loadError}</p>;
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
    const parts = [r.started ? `${r.started} ${r.started === 1 ? "dub" : "dubs"} started. You can close the board: you get a notification when each one is ready.` : ""];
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
      </div>
      <label className="ui-field">
        <span>Name</span>
        <input className="ui-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="The video's title (shown in your list of dubs)" maxLength={200} />
      </label>
      <div className="ui-field">
        <span>Languages <small>{picked.length ? `${picked.length} picked` : "pick one or more"}</small></span>
        <div className="bd-dub-langs" role="group" aria-label="Languages">
          {langs.map((l) => {
            const on = picked.includes(l.code);
            return (
              <button key={l.code} type="button" className="bd-dub-lang" aria-pressed={on} onClick={() => toggle(l.code)}>
                {l.name}{on && <i aria-hidden="true"><IconCheck size={12} /></i>}
              </button>
            );
          })}
        </div>
      </div>
      {msg && <p className={msg.ok ? "ui-ok" : "ui-error"} role="status">{msg.text}</p>}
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
      <div className="bd-dub-bay">
        <header className="bd-dub-tools">
          <span className="bd-dub-ico" aria-hidden="true"><IconLanguage size={18} /></span>
          <h3>Dubs on this board{setup ? <small>{setup.dubs.length}</small> : null}</h3>
          <label className="bd-dub-search">
            <IconSearch size={16} />
            <input className="ui-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your dubs…" aria-label="Search dubs" />
          </label>
          <p className="ui-help">Kept for 15 days. Download the audio and add it in YouTube Studio under Languages.</p>
        </header>
        {error && <p className="ui-error" role="alert">{error}</p>}
        {!setup ? <SkeletonRows rows={3} label="Loading dubs" />
          : shown.length === 0 ? (
            <div className="bd-dub-empty">
              <IconLanguage size={20} />
              <p>{setup.dubs.length ? "No dub matches your search." : "No dubs yet. The ones you start show up here."}</p>
            </div>
          ) : (
            <ul>
              {shown.map((d) => (
                <DubRow key={d.id} d={d} confirming={confirm === d.id} busy={deleting}
                  onDelete={() => setConfirm(d.id)} onCancel={() => setConfirm(null)} onConfirm={() => remove(d.id)} />
              ))}
            </ul>
          )}
      </div>
    </section>
  );
}

function DubRow({ d, confirming, onDelete, onCancel, onConfirm, busy }: {
  d: Dub; confirming: boolean; busy: boolean;
  onDelete: () => void; onCancel: () => void; onConfirm: () => void;
}) {
  const left = daysLeft(d.expiresAt);
  return (
    <li className="bd-dub-item">
      <span className="bd-dub-code" aria-hidden="true">{d.lang.slice(0, 3)}</span>
      <div className="bd-dub-text">
        <b title={d.title}>{d.title}</b>
        <small>{d.langName}{d.duration !== null ? ` · ${mmss(d.duration)}` : ""}{d.by ? ` · ${d.by}` : ""} · <time dateTime={d.createdAt} title={fmtDateTime(d.createdAt)}>{fmtAgo(d.createdAt)}</time></small>
        <span className="bd-dub-tags">
          {d.status === "dubbing" && <span className="ui-tag" data-tone="wait">Dubbing…</span>}
          {d.status === "ready" && <span className="ui-tag" data-tone="ok" title={d.expiresAt ? `Deleted on ${fmtDateTime(d.expiresAt)}` : undefined}>Ready{left !== null ? ` · ${left} ${left === 1 ? "day" : "days"} left` : ""}</span>}
          {d.status === "failed" && <span className="ui-tag" data-tone="bad" title={d.error ?? undefined}>Failed</span>}
          {d.watermark && <span className="ui-tag">With watermark</span>}
        </span>
      </div>
      <div className="bd-dub-acts">
        {d.status === "ready" && (
          <IconLink outlined label="Download" name={`Download ${d.langName} dub`} href={`/api/dubs/${d.id}?download=1`} icon={<IconDownload size={16} />} />
        )}
        <IconButton outlined label={`Delete ${d.langName} dub`} icon={<IconTrash size={16} />} onClick={onDelete} />
      </div>
      {d.status === "failed" && d.error && <p className="ui-error">{d.error}</p>}
      {d.status === "ready" && <AudioPlayer src={`/api/dubs/${d.id}`} name={`${d.title} (${d.langName})`} duration={d.duration} />}
      {confirming && (
        <div className="bd-dub-confirm" role="alert">
          <span>Delete the {d.langName} dub of “{d.title}”? Its audio file is removed for good.</span>
          <Button size="sm" disabled={busy} onClick={onCancel}>Cancel</Button>
          <Button size="sm" kind="danger" loading={busy} onClick={onConfirm}>Delete</Button>
        </div>
      )}
    </li>
  );
}
