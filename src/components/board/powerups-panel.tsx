"use client";

// Power-Ups (2026-12-23): Board menu → Power-Ups. One card per Power-Up with
// an on/off switch (board admins) and its settings underneath when it is on.
import Link from "next/link";
import { loadVoiceSetup, type VoiceSetup } from "@/app/(app)/b/voice-actions";
import { Select } from "@/components/ui/select";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { MorphIcon } from "@/components/ui/morph-icon";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  addDiscordHook, loadPowerups, refreshYoutube, removeDiscordHook, resetCalendarLink, setPowerup, testDiscordHook, updateDiscordHook,
  type DiscordHook, type PowerupState,
} from "@/app/(app)/b/powerup-actions";
import { IconAudio, IconCalendar, IconChat, IconPause, IconCheck, IconChevron, IconCopy, IconHourglass, IconPlay, IconPlus, IconRepeat, IconTrash } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { cardCode } from "@/lib/card-code";
import {
  DISCORD_DEFAULT_EVENTS, DISCORD_EVENTS, POWERUPS, repeatText, type AgingSpeed, type PowerupKind,
} from "@/lib/powerups";

const ICON: Record<PowerupKind, React.ReactNode> = {
  discord: <IconChat size={18} />,
  youtube: <IconPlay size={18} />,
  calendar: <IconCalendar size={18} />,
  repeater: <IconRepeat size={18} />,
  aging: <IconHourglass size={18} />,
  voice: <IconAudio size={18} />,
};

type Msg = (ok: boolean, text: string) => void;

export function PowerupsPanel({ boardId, code, canManage, onMsg }: { boardId: string; code: string; canManage: boolean; onMsg: Msg }) {
  const router = useRouter();
  const [state, setState] = useState<PowerupState | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [setup, setSetup] = useState(false); // Discord form open before it is connected
  // Settings of a Power-Up that is on fold away; the chevron opens them.
  const [expanded, setExpanded] = useState<Set<PowerupKind>>(new Set());
  const fold = (kind: PowerupKind, show: boolean) =>
    setExpanded((cur) => { const next = new Set(cur); if (show) next.add(kind); else next.delete(kind); return next; });

  const reload = useCallback(async () => {
    const r = await loadPowerups(boardId);
    if (r.ok) { setState(r.state); setError(""); } else setError(r.error);
  }, [boardId]);
  useEffect(() => { void reload(); }, [reload]);

  const toggle = (kind: PowerupKind, next: boolean) => {
    if (!state) return;
    fold(kind, next);
    if (kind === "discord" && next && state.discord.length === 0) { setSetup(true); return; }
    setState({ ...state, on: { ...state.on, [kind]: next } });
    if (kind === "discord" && !next) setSetup(false);
    start(async () => {
      const r = await setPowerup(boardId, kind, next, kind === "aging" ? { speed: state.aging } : undefined);
      if (!r.ok) onMsg(false, r.error);
      await reload();
      router.refresh();
    });
  };

  if (error) return <p className="field-msg">{error}</p>;
  if (!state) return <div className="pu-list" aria-busy="true">{POWERUPS.map((p) => <div key={p.kind} className="pu-card pu-skel" />)}</div>;

  return (
    <div className="pu-list">
      <p className="pu-intro">Built-in add-ons for this board. {canManage ? "Switch on the ones you need." : "Board admins switch them on and off."}</p>
      {POWERUPS.map((p) => {
        const on = state.on[p.kind];
        const open = on || (p.kind === "discord" && setup);
        const shown = open && (expanded.has(p.kind) || (p.kind === "discord" && setup));
        return (
          <section key={p.kind} className={`pu-card${on ? " is-on" : ""}`} aria-label={p.name}>
            <header className={`pu-head${open ? " is-foldable" : ""}`}
              onClick={open ? (e) => { if (!(e.target as Element).closest("label, button")) fold(p.kind, !shown); } : undefined}>
              <span className="pu-icon">{ICON[p.kind]}</span>
              <span className="pu-name"><b>{p.name}</b><small>{p.blurb}</small></span>
              {open && (
                <button type="button" className={`pu-more${shown ? " is-open" : ""}`} aria-expanded={shown} data-no-loader
                  aria-label={`${shown ? "Hide" : "Show"} ${p.name} settings`} title={shown ? "Hide settings" : "Settings"}
                  onClick={() => fold(p.kind, !shown)}>
                  <IconChevron size={16} />
                </button>
              )}
              <label className={`au-switch pu-switch${canManage ? "" : " is-locked"}`}>
                <input type="checkbox" role="switch" aria-label={`${p.name}: ${on ? "on" : "off"}`} checked={on}
                  disabled={!canManage || pending} onChange={(e) => toggle(p.kind, e.target.checked)} />
                <span className="au-switch-track" aria-hidden="true"><i /></span>
              </label>
            </header>
            {(open || p.kind !== "discord" || state.discord.length > 0) && (
              <div className={`pu-fold${shown ? " is-shown" : ""}`} inert={!shown} aria-hidden={!shown}>
              <div className="pu-body">
                {p.kind === "discord" && <DiscordBody boardId={boardId} hooks={state.discord} canManage={canManage} onMsg={onMsg}
                  onChanged={async () => { setSetup(false); await reload(); router.refresh(); }} onCancel={on ? undefined : () => setSetup(false)} />}
                {p.kind === "voice" && <VoiceBody boardId={boardId} canManage={canManage} onMsg={onMsg} />}
                {p.kind === "youtube" && <YoutubeBody boardId={boardId} ready={state.youtubeKey} onMsg={onMsg} />}
                {p.kind === "calendar" && <CalendarBody boardId={boardId} url={state.calendarUrl} canManage={canManage} onMsg={onMsg} onReset={reload} />}
                {p.kind === "repeater" && <RepeaterBody code={code} repeats={state.repeats} />}
                {p.kind === "aging" && <AgingBody speed={state.aging} canManage={canManage} pending={pending} onPick={(speed) => {
                  setState({ ...state, aging: speed });
                  start(async () => {
                    const r = await setPowerup(boardId, "aging", true, { speed });
                    if (!r.ok) onMsg(false, r.error);
                    router.refresh();
                  });
                }} />}
              </div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Discord alerts: every webhook of the board, each with its own channel and updates. */
function DiscordBody({ boardId, hooks, canManage, onMsg, onChanged, onCancel }: {
  boardId: string; hooks: DiscordHook[]; canManage: boolean; onMsg: Msg; onChanged: () => Promise<void>; onCancel?: () => void;
}) {
  const [editing, setEditing] = useState<string | "new" | null>(hooks.length ? null : "new");
  const [removing, setRemoving] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!canManage) return <p className="pu-note">Card updates from this board are posted to Discord.</p>;
  return (
    <>
      {hooks.length > 0 && (
        <ul className="dh-list">
          {hooks.map((h) => (
            <li key={h.id} className="dh-item">
              {editing === h.id ? (
                <HookForm boardId={boardId} hook={h} onMsg={onMsg} onDone={async () => { setEditing(null); await onChanged(); }} onCancel={() => setEditing(null)} />
              ) : removing === h.id ? (
                <div className="pu-confirm" role="alert">
                  <p><b>Delete the webhook &ldquo;{h.name}&rdquo;?</b> Rohtrello stops posting to that channel.{hooks.length === 1 ? " It is the last one, so Discord alerts switch off." : ""}</p>
                  <div className="pu-actions">
                    <span className="pu-grow" />
                    <button type="button" className="btn btn-light btn-sm" disabled={pending} onClick={() => setRemoving(null)}>Cancel</button>
                    <button type="button" className="btn btn-danger btn-sm" disabled={pending}
                      onClick={() => start(async () => {
                        const r = await removeDiscordHook(boardId, h.id);
                        if (!r.ok) { onMsg(false, r.error); return; }
                        setRemoving(null);
                        onMsg(true, `Webhook "${h.name}" deleted.`);
                        await onChanged();
                      })}>
                      Delete webhook
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="dh-top">
                    <b className="dh-name">{h.name}</b>
                    <span className={`status ${h.lastStatus === "failed" ? "status-bad" : "status-ok"}`}>{h.lastStatus === "failed" ? "Last post failed" : "Connected"}</span>
                  </div>
                  <p className="dh-meta">
                    Link ending …{h.hint} · {h.events.length} update{h.events.length === 1 ? "" : "s"}
                    {h.lastAt && <> · last post <time dateTime={h.lastAt} title={fmtDateTime(h.lastAt)}>{fmtAgo(h.lastAt)}</time></>}
                  </p>
                  <div className="dh-actions">
                    <button type="button" className="btn btn-light btn-sm" disabled={pending} data-no-loader
                      onClick={() => start(async () => { const r = await testDiscordHook(h.id); onMsg(r.ok, r.ok ? `Test message sent to "${h.name}".` : r.error); })}>
                      Send test
                    </button>
                    <button type="button" className="btn btn-light btn-sm" data-no-loader onClick={() => { setRemoving(null); setEditing(h.id); }}>Edit</button>
                    <button type="button" className="btn btn-light btn-sm pu-remove" data-no-loader onClick={() => { setEditing(null); setRemoving(h.id); }}>
                      <IconTrash size={14} /> Delete
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {editing === "new" ? (
        <div className="dh-item dh-new">
          <HookForm boardId={boardId} onMsg={onMsg} onDone={async () => { setEditing(null); await onChanged(); }}
            onCancel={hooks.length ? () => setEditing(null) : onCancel} />
        </div>
      ) : hooks.length < 10 && (
        <button type="button" className="btn btn-light btn-sm dh-add" data-no-loader onClick={() => { setRemoving(null); setEditing("new"); }}>
          <IconPlus size={14} /> Add a webhook
        </button>
      )}
    </>
  );
}

/** Add or edit one Discord webhook: a name, the link and the updates to post. */
function HookForm({ boardId, hook, onMsg, onDone, onCancel }: {
  boardId: string; hook?: DiscordHook; onMsg: Msg; onDone: () => Promise<void>; onCancel?: () => void;
}) {
  const [name, setName] = useState(hook?.name ?? "");
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>(hook?.events.length ? hook.events : DISCORD_DEFAULT_EVENTS);
  const [pending, start] = useTransition();
  const save = () => start(async () => {
    const r = hook ? await updateDiscordHook(hook.id, name, url, events) : await addDiscordHook(boardId, name, url, events);
    if (!r.ok) { onMsg(false, r.error); return; }
    onMsg(true, hook ? `Webhook "${name || hook.name}" saved.` : "Webhook added. Send a test message to check the channel.");
    await onDone();
  });
  return (
    <div className="dh-form">
      <label className="field">
        <span>Name</span>
        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="For example: #uploads on RohTre server" />
      </label>
      <label className="field">
        <span>{hook ? "New webhook link (leave empty to keep the current one)" : "Discord webhook link"}</span>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://discord.com/api/webhooks/…" autoComplete="off" spellCheck={false} />
      </label>
      {!hook && <p className="pu-note">In Discord: channel settings, Integrations, Webhooks, New Webhook, Copy Webhook URL. Any channel on any server works.</p>}
      <fieldset className="pu-events">
        <legend>Post when</legend>
        {DISCORD_EVENTS.map((e) => (
          <label key={e.value} className="pu-check">
            <input type="checkbox" checked={events.includes(e.value)}
              onChange={(x) => setEvents((all) => (x.target.checked ? [...all, e.value] : all.filter((v) => v !== e.value)))} />
            <span>{e.label}</span>
          </label>
        ))}
      </fieldset>
      <div className="pu-actions">
        <span className="pu-grow" />
        {onCancel && <button type="button" className="btn btn-light btn-sm" onClick={onCancel}>Cancel</button>}
        <button type="button" className="btn btn-primary btn-sm" disabled={pending || events.length === 0 || (!hook && !url.trim())} onClick={save}>
          {hook ? "Save" : "Add webhook"}
        </button>
      </div>
    </div>
  );
}

/** Voice-over (ElevenLabs): the board's default voice and model. */
function VoiceBody({ boardId, canManage, onMsg }: { boardId: string; canManage: boolean; onMsg: Msg }) {
  const router = useRouter();
  const [setup, setSetup] = useState<VoiceSetup | null>(null);
  const [error, setError] = useState("");
  const [voice, setVoice] = useState("");
  const [model, setModel] = useState("eleven_multilingual_v2");
  const [pending, start] = useTransition();
  useEffect(() => {
    let live = true;
    void loadVoiceSetup(boardId).then((r) => {
      if (!live) return;
      if (!r.ok) { setError(r.error); return; }
      setSetup(r.setup);
      setVoice(r.setup.defaults?.voiceId ?? r.setup.voices[0]?.id ?? "");
      if (r.setup.defaults) setModel(r.setup.defaults.modelId);
    });
    return () => { live = false; };
  }, [boardId]);
  if (error) return <p className="pu-note pu-warn">{error}</p>;
  if (!setup) return <SkeletonRows rows={2} lines={1} label="Loading voices" />;
  if (!setup.ready) {
    return <p className="pu-note pu-warn">Waiting for an ElevenLabs API key on the server (ELEVENLABS_API_KEY). The steps are in docs/setup.md, section 9.</p>;
  }
  const picked = setup.voices.find((v) => v.id === voice);
  return (
    <>
      <p className="pu-note">Cards get a Generate voice-over button in their Voice-over section. It reads the card's script and saves the MP3 there. Uses ElevenLabs credits (about 1 per character).</p>
      {setup.credits && (
        <p className="pu-status"><span className="status status-ok">Connected</span>
          <span>{(setup.credits.limit - setup.credits.used).toLocaleString("en-IN")} of {setup.credits.limit.toLocaleString("en-IN")} credits left this month</span></p>
      )}
      <div className="rp-field">
        <span className="rp-label">Default voice</span>
        <Select ariaLabel="Default voice" size="sm" value={voice} onChange={setVoice} disabled={!canManage}
          options={setup.voices.map((v) => ({ value: v.id, label: v.name, hint: [v.gender, v.accent, v.category].filter(Boolean).join(" · ") }))} />
      </div>
      <div className="rp-field">
        <span className="rp-label">Voice model</span>
        <Select ariaLabel="Voice model" size="sm" value={model} onChange={setModel} disabled={!canManage}
          options={setup.models.map((m) => ({ value: m.id, label: m.name, hint: m.note }))} />
      </div>
      <div className="pu-actions">
        {picked?.preview && <VoiceSample url={picked.preview} />}
        <span className="pu-grow" />
        {canManage && (
          <button type="button" className="btn btn-primary btn-sm" disabled={pending || !voice}
            onClick={() => start(async () => {
              const r = await setPowerup(boardId, "voice", true, { voice_id: voice, voice_name: picked?.name ?? "", model_id: model });
              onMsg(r.ok, r.ok ? `Default voice saved: ${picked?.name ?? "voice"}.` : r.error);
              router.refresh();
            })}>
            Save
          </button>
        )}
      </div>
    </>
  );
}

/** Plays ElevenLabs' short sample of a voice. */
export function VoiceSample({ url }: { url: string }) {
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => { audio.current?.pause(); }, []);
  useEffect(() => { audio.current?.pause(); setPlaying(false); audio.current = null; }, [url]);
  return (
    <Button size="sm" data-no-loader="" icon={playing ? <IconPause size={16} /> : <IconPlay size={16} />} onClick={() => {
      if (playing) { audio.current?.pause(); setPlaying(false); return; }
      const a = audio.current ?? new Audio(url);
      audio.current = a;
      a.onended = () => setPlaying(false);
      a.currentTime = 0;
      void a.play().then(() => setPlaying(true), () => setPlaying(false));
    }}>
      {playing ? "Stop" : "Play sample"}
    </Button>
  );
}

function YoutubeBody({ boardId, ready, onMsg }: { boardId: string; ready: boolean; onMsg: Msg }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (!ready) {
    return <p className="pu-note pu-warn">Waiting for a YouTube Data API key on the server (YOUTUBE_API_KEY). Until then no numbers show. The steps are in docs/setup.md, section 8.</p>;
  }
  return (
    <div className="pu-row">
      <p className="pu-note">Published cards show their views; the card shows views, likes and comments. Updated every 3 hours when the board is opened.</p>
      <button type="button" className="btn btn-light btn-sm" disabled={pending} data-no-loader
        onClick={() => start(async () => {
          const r = await refreshYoutube(boardId);
          onMsg(r.ok, r.ok ? (r.count ? `Updated ${r.count} video${r.count === 1 ? "" : "s"}.` : "Everything is up to date.") : r.error);
          router.refresh();
        })}>
        Refresh now
      </button>
    </div>
  );
}

function CalendarBody({ boardId, url, canManage, onMsg, onReset }: { boardId: string; url: string | null; canManage: boolean; onMsg: Msg; onReset: () => Promise<void> }) {
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState(false);
  if (!url) return null;
  return (
    <>
      <div className="pu-copy">
        <input readOnly value={url} aria-label="Calendar link" onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="btn btn-light btn-sm" data-no-loader
          onClick={() => { void navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); onMsg(true, "Calendar link copied."); }, () => onMsg(false, "Could not copy. Select the link and copy it.")); }}>
          <MorphIcon on={copied} size={14} off={<IconCopy size={14} />} onIcon={<IconCheck size={14} />} /> {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="pu-note">
        Google Calendar: Other calendars, +, From URL, then paste. Cards with a due date show up there and update by themselves.
        Anyone with this link can see the due dates and card titles.
      </p>
      {canManage && (
        <div className="pu-actions">
          <button type="button" className="btn-text btn-text-plain pu-reset" disabled={pending}
            onClick={() => start(async () => {
              const r = await resetCalendarLink(boardId);
              onMsg(r.ok, r.ok ? "New link made. The old link no longer works." : r.error);
              await onReset();
            })}>
            Make a new link
          </button>
        </div>
      )}
    </>
  );
}

function RepeaterBody({ code, repeats }: { code: string; repeats: PowerupState["repeats"] }) {
  return (
    <>
      <p className="pu-note">To make a card repeat: open it, Add to card, Repeat. Copies keep the title, description, script, labels, members and checklists.</p>
      {repeats.length > 0 && (
        <ul className="pu-repeats">
          {repeats.map((r) => (
            <li key={r.cardId}>
              <Link href={`/b/${code}?card=${r.number}`} scroll={false}>
                <span className="pu-rep-title"><b>{cardCode(code, r.number)}</b> {r.title}</span>
                <small>{repeatText({ every: r.every, weekdays: r.weekdays, monthDay: r.monthDay, hour: r.hour })} · next <time dateTime={r.nextAt}>{fmtDateTime(r.nextAt)}</time></small>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function AgingBody({ speed, canManage, pending, onPick }: { speed: AgingSpeed; canManage: boolean; pending: boolean; onPick: (s: AgingSpeed) => void }) {
  const opts: { value: AgingSpeed; label: string; hint: string }[] = [
    { value: "normal", label: "Normal", hint: "Fades after 1, 2 and 4 weeks" },
    { value: "fast", label: "Fast", hint: "Fades after 3, 7 and 14 days" },
  ];
  return (
    <>
      <div className="pu-choices" role="radiogroup" aria-label="How fast cards fade">
        {opts.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={speed === o.value} disabled={!canManage || pending}
            className={`pu-choice${speed === o.value ? " is-on" : ""}`} data-no-loader onClick={() => onPick(o.value)}>
            <b>{o.label}</b><small>{o.hint}</small>
          </button>
        ))}
      </div>
      <p className="pu-note">Any change to a card makes it fresh again. Complete cards and the Done list never fade.</p>
    </>
  );
}
