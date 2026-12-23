"use client";

// Power-Ups (2026-12-23): Board menu → Power-Ups. One card per Power-Up with
// an on/off switch (board admins) and its settings underneath when it is on.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import {
  connectDiscord, disconnectDiscord, loadPowerups, refreshYoutube, resetCalendarLink, setPowerup, testDiscord, type PowerupState,
} from "@/app/(app)/b/powerup-actions";
import { IconCalendar, IconChat, IconChevron, IconCopy, IconHourglass, IconPlay, IconRepeat, IconTrash } from "@/components/icons";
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
    if (kind === "discord" && next && !state.discord.hint) { setSetup(true); return; }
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
            {open && (
              <div className={`pu-fold${shown ? " is-shown" : ""}`} inert={!shown}>
              <div className="pu-body">
                {p.kind === "discord" && <DiscordBody boardId={boardId} state={state} canManage={canManage} onMsg={onMsg}
                  onSaved={async () => { setSetup(false); await reload(); router.refresh(); }} onCancel={on ? undefined : () => setSetup(false)}
                  onRemoved={async () => { fold("discord", false); setSetup(false); await reload(); router.refresh(); }} />}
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

function DiscordBody({ boardId, state, canManage, onMsg, onSaved, onCancel, onRemoved }: {
  boardId: string; state: PowerupState; canManage: boolean; onMsg: Msg; onSaved: () => Promise<void>; onCancel?: () => void; onRemoved: () => Promise<void>;
}) {
  const [confirm, setConfirm] = useState(false);
  const d = state.discord;
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>(d.events.length ? d.events : DISCORD_DEFAULT_EVENTS);
  const [pending, start] = useTransition();
  if (!canManage) return <p className="pu-note">Card updates from this board are posted to a Discord channel.</p>;
  const save = () => start(async () => {
    const r = await connectDiscord(boardId, url, events);
    if (!r.ok) { onMsg(false, r.error); return; }
    setUrl("");
    onMsg(true, d.hint ? "Discord settings saved." : "Discord is connected. Send a test message to check the channel.");
    await onSaved();
  });
  return (
    <>
      {d.hint && (
        <p className="pu-status">
          <span className={`status ${d.lastStatus === "failed" ? "status-bad" : "status-ok"}`}>{d.lastStatus === "failed" ? "Last post failed" : "Connected"}</span>
          <span>Webhook link ending …{d.hint}{d.lastAt && <> · last post <time dateTime={d.lastAt} title={fmtDateTime(d.lastAt)}>{fmtAgo(d.lastAt)}</time></>}</span>
        </p>
      )}
      <label className="field">
        <span>{d.hint ? "New webhook link (leave empty to keep the current one)" : "Discord webhook link"}</span>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://discord.com/api/webhooks/…" autoComplete="off" spellCheck={false} />
      </label>
      {!d.hint && <p className="pu-note">In Discord: channel settings, Integrations, Webhooks, New Webhook, Copy Webhook URL.</p>}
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
      {confirm ? (
        <div className="pu-confirm" role="alert">
          <p><b>Delete this Discord webhook?</b> Rohtrello stops posting to that channel. To connect again you need a new webhook link.</p>
          <div className="pu-actions">
            <span className="pu-grow" />
            <button type="button" className="btn btn-light btn-sm" disabled={pending} onClick={() => setConfirm(false)}>Cancel</button>
            <button type="button" className="btn btn-danger btn-sm" disabled={pending}
              onClick={() => start(async () => {
                const r = await disconnectDiscord(boardId);
                if (!r.ok) { onMsg(false, r.error); return; }
                setConfirm(false);
                onMsg(true, "Discord disconnected. The webhook was deleted.");
                await onRemoved();
              })}>
              Delete webhook
            </button>
          </div>
        </div>
      ) : (
      <div className="pu-actions">
        {d.hint && (
          <button type="button" className="btn btn-light btn-sm pu-remove" disabled={pending} data-no-loader onClick={() => setConfirm(true)}>
            <IconTrash size={14} /> Disconnect
          </button>
        )}
        {d.hint && (
          <button type="button" className="btn btn-light btn-sm" disabled={pending} data-no-loader
            onClick={() => start(async () => { const r = await testDiscord(boardId); onMsg(r.ok, r.ok ? "Test message sent. It shows in Discord within a few seconds." : r.error); })}>
            Send test
          </button>
        )}
        <span className="pu-grow" />
        {onCancel && <button type="button" className="btn btn-light btn-sm" onClick={onCancel}>Cancel</button>}
        <button type="button" className="btn btn-primary btn-sm" disabled={pending || events.length === 0 || (!d.hint && !url.trim())} onClick={save}>
          {d.hint ? "Save" : "Connect"}
        </button>
      </div>
      )}
    </>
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
  if (!url) return null;
  return (
    <>
      <div className="pu-copy">
        <input readOnly value={url} aria-label="Calendar link" onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="btn btn-light btn-sm" data-no-loader
          onClick={() => { void navigator.clipboard.writeText(url).then(() => onMsg(true, "Calendar link copied."), () => onMsg(false, "Could not copy. Select the link and copy it.")); }}>
          <IconCopy size={14} /> Copy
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
