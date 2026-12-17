"use client";

// Month calendar for picking a due date (Trello-style): « ‹ Month Year › »,
// a 6-week grid, today underlined, the picked day filled, then the due date
// as text plus a time dropdown, and Save / Remove. Dates and times are in
// India time (src/lib/due.ts), the team's time zone.
// With `more` (the card's Dates popup, 2026-12-17) it also has a start date
// (click its box, then a day), Recurring and a due-date reminder, like Trello;
// the days between start and due are tinted.
import { useMemo, useState } from "react";
import { Select } from "@/components/ui/select";
import { istParts, istToIso, REMINDERS, REPEATS, type DateMore, type Repeat } from "@/lib/due";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// 30-minute steps, labelled like "9:00 AM".
const TIMES = Array.from({ length: 48 }, (_, i) => {
  const h = Math.floor(i / 2);
  const m = i % 2 ? "30" : "00";
  const value = `${String(h).padStart(2, "0")}:${m}`;
  const label = `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? "AM" : "PM"}`;
  return { value, label };
});

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`; // m is 0-based
const toShown = (date: string) => (date ? `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}` : "");

/** "4/12/2026" or "04-12-2026" (day first, India style) to "2026-12-04". */
function fromTyped(v: string): string | null {
  const m = v.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
  return ymd(y, mo - 1, d);
}

export function DateCalendar({ value, busy, onSave, onRemove, label = "Due date", defaultTime = "18:00", more }: {
  value: string | null; // ISO instant or null
  busy?: boolean;
  onSave: (iso: string | null, more?: DateMore) => void;
  more?: DateMore; // card dates: start date, repeat, reminder
  onRemove?: () => void; // shown when a date is already set
  label?: string;
  defaultTime?: string;
}) {
  const today = istParts(new Date().toISOString()).date;
  const startParts = value ? istParts(value) : null;
  const [date, setDate] = useState(startParts?.date ?? "");
  const [time, setTime] = useState(startParts?.time ?? defaultTime);
  const [typed, setTyped] = useState(toShown(startParts?.date ?? ""));
  const [typedBad, setTypedBad] = useState(false);
  // start date (card Dates popup only)
  const startIst = more?.start ? istParts(more.start).date : "";
  const [start, setStart] = useState(startIst);
  const [startTyped, setStartTyped] = useState(toShown(startIst));
  const [target, setTarget] = useState<"due" | "start">(startIst && !startParts ? "start" : "due");
  const [repeat, setRepeat] = useState<Repeat>(more?.repeat ?? "never");
  const [reminder, setReminder] = useState(more ? (more.reminder === null ? "none" : String(more.reminder)) : "none");
  const base = date || start || today;
  const [view, setView] = useState({ y: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) - 1 });

  const cells = useMemo(() => {
    const first = new Date(Date.UTC(view.y, view.m, 1));
    const startDay = first.getUTCDay();
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(Date.UTC(view.y, view.m, 1 - startDay + i));
      return { key: ymd(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), day: d.getUTCDate(), inMonth: d.getUTCMonth() === view.m };
    });
  }, [view]);

  const shift = (months: number) => setView((v) => {
    const t = new Date(Date.UTC(v.y, v.m + months, 1));
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() };
  });
  const pickDue = (d: string) => { setDate(d); setTyped(toShown(d)); setTypedBad(false); };
  const pickStart = (d: string) => { setStart(d); setStartTyped(toShown(d)); };
  // a calendar click fills whichever box is active (start or due)
  const pick = (d: string) => (more && target === "start" ? pickStart(d) : pickDue(d));
  const lo = start && date ? (start < date ? start : date) : "";
  const hi = start && date ? (start < date ? date : start) : "";
  const startAfterDue = Boolean(more && start && date && start > date);
  // Keep the time in the list even if an older due date used another minute.
  const timeOptions = TIMES.some((t) => t.value === time) ? TIMES : [{ value: time, label: time }, ...TIMES];

  return (
    <div className="dc">
      <div className="dc-nav">
        <button type="button" className="dc-arrow" aria-label="Previous year" onClick={() => shift(-12)}>«</button>
        <button type="button" className="dc-arrow" aria-label="Previous month" onClick={() => shift(-1)}>‹</button>
        <b aria-live="polite">{MONTHS[view.m]} {view.y}</b>
        <button type="button" className="dc-arrow" aria-label="Next month" onClick={() => shift(1)}>›</button>
        <button type="button" className="dc-arrow" aria-label="Next year" onClick={() => shift(12)}>»</button>
      </div>
      <div className="dc-grid" role="grid" aria-label={`${MONTHS[view.m]} ${view.y}`}>
        {WEEKDAYS.map((w) => <span key={w} className="dc-wd" role="columnheader">{w}</span>)}
        {cells.map((c) => (
          <button
            key={c.key}
            type="button"
            role="gridcell"
            aria-selected={c.key === date}
            aria-label={c.key}
            className={`dc-day${c.inMonth ? "" : " is-out"}${c.key === today ? " is-today" : ""}${c.key === date ? " is-on" : ""}${more && c.key === start ? " is-start" : ""}${lo && c.key > lo && c.key < hi ? " is-range" : ""}`}
            onClick={() => { pick(c.key); if (!c.inMonth) setView({ y: Number(c.key.slice(0, 4)), m: Number(c.key.slice(5, 7)) - 1 }); }}
          >
            {c.day}
          </button>
        ))}
      </div>

      {more && (
        <>
          <p className="dc-label">Start date</p>
          <div className={`dc-row dc-row-start${target === "start" ? " is-target" : ""}`} onClick={() => setTarget("start")}>
            <input type="checkbox" className="dc-check" checked={Boolean(start)} aria-label="Use a start date"
              onChange={(e) => { if (e.target.checked) { pickStart(start || date || today); setTarget("start"); } else { setStart(""); setStartTyped(""); setTarget("due"); } }} />
            <input className="dc-input" value={startTyped} placeholder="DD/MM/YYYY" aria-label="Start date (day/month/year)" disabled={!start}
              onFocus={() => setTarget("start")} onChange={(e) => setStartTyped(e.target.value)}
              onBlur={() => { const d = fromTyped(startTyped); if (d) { pickStart(d); setView({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) - 1 }); } }} />
          </div>
        </>
      )}
      <p className="dc-label">{label}</p>
      <div className={`dc-row${more && target === "due" ? " is-target" : ""}`} onClick={() => setTarget("due")}>
        <input
          type="checkbox"
          className="dc-check"
          checked={Boolean(date)}
          aria-label={`Use a ${label.toLowerCase()}`}
          onChange={(e) => { if (e.target.checked) { pickDue(date || today); setTarget("due"); } else { setDate(""); setTyped(""); } }}
        />
        <input
          className={`dc-input${typedBad ? " is-bad" : ""}`}
          value={typed}
          placeholder="DD/MM/YYYY"
          aria-label={`${label} (day/month/year)`}
          disabled={!date}
          onFocus={() => setTarget("due")}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={() => {
            const d = fromTyped(typed);
            if (d) { pickDue(d); setView({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) - 1 }); } else if (typed.trim()) setTypedBad(true);
          }}
        />
        <Select ariaLabel="Time (India)" size="sm" className="dc-time" value={time} disabled={!date} options={timeOptions} onChange={setTime} />
      </div>
      {typedBad && <p className="field-msg">Type the date as day/month/year, for example 04/12/2026.</p>}
      <p className="dc-note">India time</p>
      {startAfterDue && <p className="field-msg">The start date must be on or before the due date.</p>}

      {more && (
        <>
          <p className="dc-label">Recurring</p>
          <Select ariaLabel="Recurring" size="sm" className="rt-block" value={repeat} disabled={!date}
            options={REPEATS.map((r) => ({ value: r.value, label: r.label }))} onChange={(v) => setRepeat(v as Repeat)} />
          {date && repeat !== "never" && <p className="dc-note">When the due date passes, it moves on to the next one by itself.</p>}
          <p className="dc-label">Set due date reminder</p>
          <Select ariaLabel="Due date reminder" size="sm" className="rt-block" value={reminder} disabled={!date}
            options={REMINDERS} onChange={setReminder} />
          <p className="dc-note">Reminders go to everyone on this card, in their notifications.</p>
        </>
      )}

      <button type="button" className="btn btn-primary dc-save" disabled={busy || (more ? !date && !start : !date) || startAfterDue}
        onClick={() => {
          const iso = date ? istToIso(date, time) : null;
          if (!more) { if (iso) onSave(iso); return; }
          onSave(iso, {
            start: start ? istToIso(start, "00:00") : null,
            repeat: date ? repeat : "never",
            reminder: reminder === "none" ? null : Number(reminder),
          });
        }}>
        Save
      </button>
      {(value || (more && more.start)) && onRemove && <button type="button" className="btn btn-light dc-save" disabled={busy} onClick={onRemove}>Remove</button>}
    </div>
  );
}
