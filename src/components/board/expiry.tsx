"use client";

// The 15-day rule, made visible.
// - TrashLid: the trash icon with a lid that lifts now and then (card fronts
//   and the countdown), so a card on the clock is noticed from the list.
// - ExpiryCountdown: inside the open card, a ring that empties as the days run
//   out, the days left in big type and a live timer that ticks every second.
// Motion stops for people who ask for reduced motion.
import { useEffect, useState } from "react";
import { fmtDateTime } from "@/lib/format";
import { EXPIRY_REASON, KEEP_MAX } from "@/lib/expiry";

const DAY = 86_400_000;
const SPAN = 15 * DAY; // the rule's clock; each keep adds another 15 days

export function TrashLid({ size = 14 }: { size?: number }) {
  return (
    <svg className="trash-lid" width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g className="tl-lid"><path d="M4.25 5.75h11.5M8 5.75V4.5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.25" /></g>
      <path d="M6 5.75l.6 9.6a1.5 1.5 0 0 0 1.5 1.4h3.8a1.5 1.5 0 0 0 1.5-1.4l.6-9.6M8.75 9v4.5M11.25 9v4.5" />
    </svg>
  );
}

const two = (n: number) => String(n).padStart(2, "0");

export function ExpiryCountdown({ at, reason, keeps, canKeep, busy, onKeep, onDownload }: {
  at: string; reason: string; keeps: number; canKeep: boolean; busy: boolean; onKeep: () => void; onDownload?: () => void;
}) {
  const end = new Date(at).getTime();
  const [now, setNow] = useState<number | null>(null); // set after mount, so server and browser render the same first frame
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const ms = Math.max(0, end - (now ?? Date.now()));
  const d = Math.floor(ms / DAY);
  const days = d; // whole days left, so the title and the timer always agree
  const warn = days < 3;
  const h = Math.floor((ms % DAY) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const total = (SPAN / DAY) * (1 + keeps); // 15 days, or 30/45 after a keep
  const left = Math.min(1, ms / (total * DAY)); // share of the clock still left
  const stop = reason === "complete" ? "Untick complete to stop the clock."
    : reason === "done" ? "Move it out of the Done list to stop the clock."
    : reason === "archived" ? "Restore it to stop the clock." : "";

  return (
    <div className={`xp${warn ? " is-warn" : ""}`} role="status" aria-label={days === 0 ? "Deleted in less than a day" : `Deleted in ${days} day${days === 1 ? "" : "s"}`}>
      <span className="xp-icon" aria-hidden="true"><TrashLid size={20} /></span>
      <div className="xp-main">
        <p className="xp-title">
          <b>{days === 0 ? <>Deleted in <em>less than a day</em></> : <>Deleted in <em>{days} day{days === 1 ? "" : "s"}</em></>}</b>
          <span className="xp-timer" aria-hidden={now === null}>
            {now === null ? " " : <>{d}d {two(h)}:{two(m)}:<span key={s} className="xp-sec">{two(s)}</span></>}
          </span>
        </p>
        <span className="xp-track" title={`${Math.min(days, total)} of ${total} days left`} aria-hidden="true">
          <i style={{ width: `${(left * 100).toFixed(2)}%` }} />
        </span>
        <p className="xp-note">
          On {fmtDateTime(at)}, because {EXPIRY_REASON[reason] ?? "of the 15-day rule"}: the card, its files, comments and activity. {stop}
        </p>
      </div>
      <div className="xp-actions">
      {onDownload && (
        <button type="button" className="btn btn-light btn-sm xp-keep" disabled={busy} onClick={onDownload} title="Every file of the card plus a text file of its fields">
          Download ZIP
        </button>
      )}
      {canKeep && keeps < KEEP_MAX && (
        <button type="button" className="btn btn-light btn-sm xp-keep" disabled={busy} onClick={onKeep}>
          Keep 15 more days{keeps ? ` (${KEEP_MAX - keeps} left)` : ""}
        </button>
      )}
      </div>
    </div>
  );
}
