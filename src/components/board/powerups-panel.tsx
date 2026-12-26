"use client";

// Power-Ups (2026-12-23), opened from the plug in the board bar. One box per
// Power-Up with an on/off switch (board admins) and its settings underneath,
// folded away until the arrow opens them.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  addDiscordHook, loadPowerups, refreshYoutube, removeDiscordHook, resetCalendarLink, setPowerup, testDiscordHook, updateDiscordHook,
  type DiscordHook, type PowerupState,
} from "@/app/(app)/b/powerup-actions";
import { loadVoiceSetup, type VoiceSetup } from "@/app/(app)/b/voice-actions";
import { IconAudio, IconCalendar, IconChat, IconChevron, IconHourglass, IconPause, IconPlay, IconPlus, IconRepeat } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { CopyField } from "@/components/ui/core/copy-field";
import { IconButton } from "@/components/ui/core/icon-button";
import { Row } from "@/components/ui/core/row";
import { Select } from "@/components/ui/core/select";
import { usePopup } from "@/components/ui/core/steps";
import { Switch } from "@/components/ui/core/switch";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { cardCode } from "@/lib/card-code";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import {
  DISCORD_DEFAULT_EVENTS, DISCORD_EVENTS, POWERUPS, repeatText, type AgingSpeed, type PowerupKind,
} from "@/lib/powerups";
import { Ask } from "./card-parts";
import type { Say } from "./use-message";

const ICON: Record<PowerupKind, React.ReactNode> = {
  discord: <IconChat size={18} />,
  youtube: <IconPlay size={18} />,
  calendar: <IconCalendar size={18} />,
  repeater: <IconRepeat size={18} />,
  aging: <IconHourglass size={18} />,
  voice: <IconAudio size={18} />,
};

export function PowerupsPanel({ boardId, code, canManage, onMsg }: { boardId: string; code: string; canManage: boolean; onMsg: Say }) {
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

  if (error) return <p className="ui-error">{error}</p>;
  if (!state) return <SkeletonRows rows={5} avatar label="Loading Power-Ups" />;

  return (
    <div className="bd-pus">
      <p className="ui-help">Built-in add-ons for this board. {canManage ? "Switch on the ones you need." : "Board admins switch them on and off."}</p>
      {POWERUPS.map((p) => {
        const on = state.on[p.kind];
        const open = on || (p.kind === "discord" && setup);
        const shown = open && (expanded.has(p.kind) || (p.kind === "discord" && setup));
        return (
          <section key={p.kind} className="bd-pu" aria-label={p.name}>
            {/* a click anywhere on the heading opens the settings, as before */}
            <header data-open={open || undefined} onClick={open ? (e) => { if (!(e.target as Element).closest("label, button")) fold(p.kind, !shown); } : undefined}>
              <span className="bd-pu-icon" data-on={on || undefined} aria-hidden="true">{ICON[p.kind]}</span>
              <div className="bd-pu-name"><b>{p.name}</b><small>{p.blurb}</small></div>
              {open && (
                <IconButton className="bd-pu-more" label={`${shown ? "Hide" : "Show"} ${p.name} settings`} data-no-loader="" aria-expanded={shown} icon={<IconChevron size={16} />}
                  onClick={() => fold(p.kind, !shown)} />
              )}
              <Switch label={`${p.name}: ${on ? "on" : "off"}`} hideLabel checked={on} disabled={!canManage || pending} onChange={(next) => toggle(p.kind, next)} />
            </header>
            {(open || p.kind !== "discord" || state.discord.length > 0) && (
              <div className="bd-pu-fold" data-open={shown || undefined} inert={!shown} aria-hidden={!shown}>
                <div>
                  <div className="bd-pu-body">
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
  boardId: string; hooks: DiscordHook[]; canManage: boolean; onMsg: Say; onChanged: () => Promise<void>; onCancel?: () => void;
}) {
  const [editing, setEditing] = useState<string | "new" | null>(hooks.length ? null : "new");
  const [removing, setRemoving] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!canManage) return <p className="ui-help">Card updates from this board are posted to Discord.</p>;
  return (
    <>
      {hooks.map((h) => (
        <div key={h.id} className="bd-hook">
          {editing === h.id ? (
            <HookForm boardId={boardId} hook={h} onMsg={onMsg} onDone={async () => { setEditing(null); await onChanged(); }} onCancel={() => setEditing(null)} />
          ) : (
            <>
              <div className="bd-hook-top">
                <b>{h.name}</b>
                <span className="ui-tag" data-tone={h.lastStatus === "failed" ? "bad" : "ok"}>{h.lastStatus === "failed" ? "Last post failed" : "Connected"}</span>
              </div>
              <p className="ui-help">
                Link ending …{h.hint} · {h.events.length} update{h.events.length === 1 ? "" : "s"}
                {h.lastAt && <> · last post <time dateTime={h.lastAt} title={fmtDateTime(h.lastAt)}>{fmtAgo(h.lastAt)}</time></>}
              </p>
              {removing === h.id ? (
                <Ask yes="Delete webhook" busy={pending} onNo={() => setRemoving(null)}
                  onYes={() => start(async () => {
                    const r = await removeDiscordHook(boardId, h.id);
                    if (!r.ok) { onMsg(false, r.error); return; }
                    setRemoving(null);
                    onMsg(true, `Webhook "${h.name}" deleted.`);
                    await onChanged();
                  })}>
                  Delete the webhook “{h.name}”? Rohtrello stops posting to that channel.{hooks.length === 1 ? " It is the last one, so Discord alerts switch off." : ""}
                </Ask>
              ) : (
                <div className="bd-pu-acts">
                  <Button size="sm" disabled={pending} data-no-loader=""
                    onClick={() => start(async () => { const r = await testDiscordHook(h.id); onMsg(r.ok, r.ok ? `Test message sent to "${h.name}".` : r.error); })}>Send test</Button>
                  <Button size="sm" onClick={() => { setRemoving(null); setEditing(h.id); }}>Edit</Button>
                  <Button size="sm" risky onClick={() => { setEditing(null); setRemoving(h.id); }}>Delete</Button>
                </div>
              )}
            </>
          )}
        </div>
      ))}
      {editing === "new" ? (
        <div className="bd-hook">
          <HookForm boardId={boardId} onMsg={onMsg} onDone={async () => { setEditing(null); await onChanged(); }}
            onCancel={hooks.length ? () => setEditing(null) : onCancel} />
        </div>
      ) : hooks.length < 10 && (
        <Button size="sm" full icon={<IconPlus size={16} />} onClick={() => { setRemoving(null); setEditing("new"); }}>Add a webhook</Button>
      )}
    </>
  );
}

/** Add or edit one Discord webhook: a name, the link and the updates to post. */
function HookForm({ boardId, hook, onMsg, onDone, onCancel }: {
  boardId: string; hook?: DiscordHook; onMsg: Say; onDone: () => Promise<void>; onCancel?: () => void;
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
    <div className="bd-form">
      <label className="ui-field">
        <span>Name</span>
        <input className="ui-input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="For example: #uploads on RohTre server" />
      </label>
      <label className="ui-field">
        <span>{hook ? "New webhook link (leave empty to keep the current one)" : "Discord webhook link"}</span>
        <input className="ui-input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://discord.com/api/webhooks/…" autoComplete="off" spellCheck={false} />
        {!hook && <small>In Discord: channel settings, Integrations, Webhooks, New Webhook, Copy Webhook URL. Any channel on any server works.</small>}
      </label>
      <div className="ui-field" role="group" aria-label="Post when">
        <span>Post when</span>
        <div className="bd-ticks">
          {DISCORD_EVENTS.map((e) => (
            <label key={e.value}>
              <input type="checkbox" className="bd-check" checked={events.includes(e.value)}
                onChange={(x) => setEvents((all) => (x.target.checked ? [...all, e.value] : all.filter((v) => v !== e.value)))} />
              {e.label}
            </label>
          ))}
        </div>
      </div>
      <div className="bd-pu-acts">
        {onCancel && <Button size="sm" onClick={onCancel}>Cancel</Button>}
        <Button size="sm" kind="primary" loading={pending} disabled={events.length === 0 || (!hook && !url.trim())} onClick={save}>{hook ? "Save" : "Add webhook"}</Button>
      </div>
    </div>
  );
}

/** Voice-over (ElevenLabs): the board's default voice and model. */
function VoiceBody({ boardId, canManage, onMsg }: { boardId: string; canManage: boolean; onMsg: Say }) {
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
  if (error) return <p className="ui-error">{error}</p>;
  if (!setup) return <SkeletonRows rows={2} lines={1} label="Loading voices" />;
  if (!setup.ready) {
    return <p className="ui-help">Waiting for an ElevenLabs API key on the server (ELEVENLABS_API_KEY). The steps are in docs/setup.md, section 9.</p>;
  }
  const picked = setup.voices.find((v) => v.id === voice);
  return (
    <>
      <p className="ui-help">Cards get a Generate voice-over button in their Voice-over section. It reads the card&apos;s script and saves the MP3 there. Uses ElevenLabs credits (about 1 per character).</p>
      {setup.credits && (
        <p className="ui-help"><span className="ui-tag" data-tone="ok">Connected</span> {(setup.credits.limit - setup.credits.used).toLocaleString("en-IN")} of {setup.credits.limit.toLocaleString("en-IN")} credits left this month</p>
      )}
      <div className="ui-field">
        <span>Default voice</span>
        <Select ariaLabel="Default voice" value={voice} onChange={setVoice} disabled={!canManage}
          options={setup.voices.map((v) => ({ value: v.id, label: v.name, hint: [v.gender, v.accent, v.category].filter(Boolean).join(" · ") }))} />
      </div>
      <div className="ui-field">
        <span>Voice model</span>
        <Select ariaLabel="Voice model" value={model} onChange={setModel} disabled={!canManage}
          options={setup.models.map((m) => ({ value: m.id, label: m.name, hint: m.note }))} />
      </div>
      <div className="bd-pu-acts">
        {picked?.preview && <VoiceSample url={picked.preview} />}
        {canManage && (
          <Button size="sm" kind="primary" loading={pending} disabled={!voice}
            onClick={() => start(async () => {
              const r = await setPowerup(boardId, "voice", true, { voice_id: voice, voice_name: picked?.name ?? "", model_id: model });
              onMsg(r.ok, r.ok ? `Default voice saved: ${picked?.name ?? "voice"}.` : r.error);
              router.refresh();
            })}>Save</Button>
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

function YoutubeBody({ boardId, ready, onMsg }: { boardId: string; ready: boolean; onMsg: Say }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (!ready) {
    return <p className="ui-help">Waiting for a YouTube Data API key on the server (YOUTUBE_API_KEY). Until then no numbers show. The steps are in docs/setup.md, section 8.</p>;
  }
  return (
    <>
      <p className="ui-help">Published cards show their views; the card shows views, likes and comments. Updated every 3 hours when the board is opened.</p>
      <div className="bd-pu-acts">
        <Button size="sm" loading={pending}
          onClick={() => start(async () => {
            const r = await refreshYoutube(boardId);
            onMsg(r.ok, r.ok ? (r.count ? `Updated ${r.count} video${r.count === 1 ? "" : "s"}.` : "Everything is up to date.") : r.error);
            router.refresh();
          })}>Refresh now</Button>
      </div>
    </>
  );
}

function CalendarBody({ boardId, url, canManage, onMsg, onReset }: { boardId: string; url: string | null; canManage: boolean; onMsg: Say; onReset: () => Promise<void> }) {
  const [pending, start] = useTransition();
  if (!url) return null;
  return (
    <>
      <CopyField label="Calendar link" value={url} onCopied={(ok) => onMsg(ok, ok ? "Calendar link copied." : "Could not copy. Select the link and copy it.")}
        help="Google Calendar: Other calendars, +, From URL, then paste. Cards with a due date show up there and update by themselves. Anyone with this link can see the due dates and card titles." />
      {canManage && (
        <div className="bd-pu-acts">
          <Button size="sm" loading={pending}
            onClick={() => start(async () => {
              const r = await resetCalendarLink(boardId);
              onMsg(r.ok, r.ok ? "New link made. The old link no longer works." : r.error);
              await onReset();
            })}>Make a new link</Button>
        </div>
      )}
    </>
  );
}

function RepeaterBody({ code, repeats }: { code: string; repeats: PowerupState["repeats"] }) {
  const popup = usePopup();
  return (
    <>
      <p className="ui-help">To make a card repeat: open it, Add to card, Repeat. Copies keep the title, description, script, labels, members and checklists.</p>
      {repeats.length > 0 && (
        <ul className="bd-repeats">
          {repeats.map((r) => (
            <li key={r.cardId}>
              <Link href={`/b/${code}?card=${r.number}`} scroll={false} onClick={popup.close}><span className="bd-code">{cardCode(code, r.number)}</span> {r.title}</Link>
              <small>{repeatText({ every: r.every, weekdays: r.weekdays, monthDay: r.monthDay, hour: r.hour })} · next <time dateTime={r.nextAt}>{fmtDateTime(r.nextAt)}</time></small>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function AgingBody({ speed, canManage, pending, onPick }: { speed: AgingSpeed; canManage: boolean; pending: boolean; onPick: (s: AgingSpeed) => void }) {
  return (
    <>
      <div className="bd-rows" role="group" aria-label="How fast cards fade">
        {([["normal", "Normal", "Fades after 1, 2 and 4 weeks"], ["fast", "Fast", "Fades after 3, 7 and 14 days"]] as const).map(([v, name, note]) => (
          <Row key={v} note={note} checked={speed === v} disabled={!canManage || pending} onClick={() => onPick(v)}>{name}</Row>
        ))}
      </div>
      <p className="ui-help">Any change to a card makes it fresh again. Complete cards and the Done list never fade.</p>
    </>
  );
}
