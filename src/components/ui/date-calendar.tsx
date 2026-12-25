"use client";

// Month calendar for picking a due date (Trello-style): « ‹ Month Year › »,
// a 6-week grid, today underlined, the picked day filled, then the due date
// as text plus a time dropdown, and Save / Remove. Dates and times are in
// India time (src/lib/due.ts), the team's time zone.
// With `more` (the card's Dates popup, 2026-12-17) it also has a start date
// (click its box, then a day), Recurring and a due-date reminder, like Trello;
// the days between start and due are tinted.
import { useMemo, useRef, useState } from "react";
import { IconChevron } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { IconButton } from "@/components/ui/core/icon-button";
import { Select } from "@/components/ui/core/select";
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
const monthOf = (d: string) => ({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) - 1 });
const plusDays = (d: string, n: number) => { const t = new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)) + n)); return ymd(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()); };
const KEY_DAYS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 };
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
  const [view, setView] = useState(monthOf(base));
  const [cursor, setCursor] = useState(base); // the day the arrow keys are on
  const grid = useRef<HTMLDivElement>(null);

  const cells = useMemo(() => {
    const first = new Date(Date.UTC(view.y, view.m, 1));
    const startDay = first.getUTCDay();
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(Date.UTC(view.y, view.m, 1 - startDay + i));
      return { key: ymd(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), day: d.getUTCDate(), inMonth: d.getUTCMonth() === view.m };
    });
  }, [view]);

  // 09 Slide direction: later months come in from the right, earlier ones from the left
  const slide = (to: number) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    grid.current?.animate([{ opacity: 0, transform: `translateX(${to > 0 ? 12 : -12}px)` }, { opacity: 1, transform: "none" }], { duration: 160, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
  };
  const shift = (months: number) => {
    slide(months);
    setView((v) => {
      const t = new Date(Date.UTC(v.y, v.m + months, 1));
      return { y: t.getUTCFullYear(), m: t.getUTCMonth() };
    });
  };
  const show = (d: string) => {
    const to = monthOf(d);
    const diff = (to.y - view.y) * 12 + to.m - view.m;
    if (diff) { slide(diff); setView(to); }
    setCursor(d);
  };
  const onGridKey = (e: React.KeyboardEvent) => {
    const day = (e.target as HTMLElement).dataset.day;
    const step = KEY_DAYS[e.key];
    if (!day || !step) return;
    e.preventDefault();
    const next = plusDays(day, step);
    show(next);
    requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus());
  };
  const pickDue = (d: string) => { setDate(d); setTyped(toShown(d)); setTypedBad(false); };
  const pickStart = (d: string) => { setStart(d); setStartTyped(toShown(d)); };
  // a calendar click fills whichever box is active (start or due)
  const pick = (d: string) => (more && target === "start" ? pickStart(d) : pickDue(d));
  const lo = start && date ? (start < date ? start : date) : "";
  const hi = start && date ? (start < date ? date : start) : "";
  const startAfterDue = Boolean(more && start && date && start > date);
  const tabDay = cells.some((c) => c.key === cursor) ? cursor : ymd(view.y, view.m, 1);
  // Keep the time in the list even if an older due date used another minute.
  const timeOptions = TIMES.some((t) => t.value === time) ? TIMES : [{ value: time, label: time }, ...TIMES];

  return (
    <div className="bd-cal bd-form">
      <div className="bd-cal-nav">
        <IconButton label="Previous year" icon={<Double back />} onClick={() => shift(-12)} />
        <IconButton label="Previous month" icon={<IconChevron size={16} className="bd-back" />} onClick={() => shift(-1)} />
        <b aria-live="polite">{MONTHS[view.m]} {view.y}</b>
        <IconButton label="Next month" icon={<IconChevron size={16} />} onClick={() => shift(1)} />
        <IconButton label="Next year" icon={<Double />} onClick={() => shift(12)} />
      </div>
      <div className="bd-cal-grid" ref={grid} role="grid" aria-label={`${MONTHS[view.m]} ${view.y}`} onKeyDown={onGridKey}>
        {WEEKDAYS.map((w) => <span key={w} className="bd-cal-wd" role="columnheader">{w}</span>)}
        {cells.map((c) => (
          <button
            key={c.key}
            type="button"
            role="gridcell"
            className="bd-cal-day"
            data-day={c.key}
            data-out={!c.inMonth || undefined}
            data-today={c.key === today || undefined}
            data-on={c.key === date || undefined}
            data-start={(more && c.key === start) || undefined}
            data-between={(lo && c.key > lo && c.key < hi) || undefined}
            tabIndex={c.key === tabDay ? 0 : -1}
            aria-selected={c.key === date}
            aria-label={c.key}
            onClick={() => { pick(c.key); show(c.key); }}
          >
            {c.day}
          </button>
        ))}
      </div>

      {more && (
        <div className="ui-field">
          <span>Start date</span>
          <div className="bd-cal-row" data-target={target === "start" || undefined} onClick={() => setTarget("start")}>
            <input type="checkbox" className="bd-check" checked={Boolean(start)} aria-label="Use a start date"
              onChange={(e) => { if (e.target.checked) { pickStart(start || date || today); setTarget("start"); } else { setStart(""); setStartTyped(""); setTarget("due"); } }} />
            <input className="ui-input" value={startTyped} placeholder="DD/MM/YYYY" aria-label="Start date (day/month/year)" disabled={!start}
              onFocus={() => setTarget("start")} onChange={(e) => setStartTyped(e.target.value)}
              onBlur={() => { const d = fromTyped(startTyped); if (d) { pickStart(d); show(d); } }} />
          </div>
        </div>
      )}
      <div className="ui-field">
        <span>{label} (India time)</span>
        <div className="bd-cal-row" data-target={(more && target === "due") || undefined} onClick={() => setTarget("due")}>
          <input
            type="checkbox"
            className="bd-check"
            checked={Boolean(date)}
            aria-label={`Use a ${label.toLowerCase()}`}
            onChange={(e) => { if (e.target.checked) { pickDue(date || today); setTarget("due"); } else { setDate(""); setTyped(""); } }}
          />
          <input
            className="ui-input"
            aria-invalid={typedBad || undefined}
            value={typed}
            placeholder="DD/MM/YYYY"
            aria-label={`${label} (day/month/year)`}
            disabled={!date}
            onFocus={() => setTarget("due")}
            onChange={(e) => setTyped(e.target.value)}
            onBlur={() => {
              const d = fromTyped(typed);
              if (d) { pickDue(d); show(d); } else if (typed.trim()) setTypedBad(true);
            }}
          />
          <Select ariaLabel="Time (India)" value={time} disabled={!date} options={timeOptions} onChange={setTime} />
        </div>
        {typedBad && <p className="ui-error">Type the date as day/month/year, for example 04/12/2026.</p>}
        {startAfterDue && <p className="ui-error">The start date must be on or before the due date.</p>}
      </div>

      {more && (
        <>
          <div className="ui-field">
            <span>Recurring</span>
            <Select ariaLabel="Recurring" value={repeat} disabled={!date} options={REPEATS.map((r) => ({ value: r.value, label: r.label }))} onChange={(v) => setRepeat(v as Repeat)} />
            {date && repeat !== "never" && <small>When the due date passes, it moves on to the next one by itself.</small>}
          </div>
          <div className="ui-field">
            <span>Due date reminder</span>
            <Select ariaLabel="Due date reminder" value={reminder} disabled={!date} options={REMINDERS} onChange={setReminder} />
            <small>Reminders go to everyone on this card, in their notifications.</small>
          </div>
        </>
      )}

      <div className="bd-cal-foot">
        <Button kind="primary" size="md" full disabled={busy || (more ? !date && !start : !date) || startAfterDue}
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
        </Button>
        {(value || (more && more.start)) && onRemove && <Button size="md" full disabled={busy} onClick={onRemove}>Remove</Button>}
      </div>
    </div>
  );
}

function Double({ back = false }: { back?: boolean }) {
  return (
    <svg className={back ? "bd-back" : undefined} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 5 5 5-5 5M10.5 5l5 5-5 5" />
    </svg>
  );
}
