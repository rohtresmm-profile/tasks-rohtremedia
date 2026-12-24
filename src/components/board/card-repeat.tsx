"use client";

// Card repeater Power-Up (2026-12-23): the "Repeat card" popup. Sets when a
// copy of this card is made (every day, some weekdays, or a day of the
// month, at an hour, India time) and whether the copy gets a due date.
import { useRouter } from "next/navigation";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { useEffect, useState, useTransition } from "react";
import { clearCardRepeat, loadCardRepeat, setCardRepeat } from "@/app/(app)/b/powerup-actions";
import { Select } from "@/components/ui/select";
import { fmtDateTime } from "@/lib/format";
import { WEEKDAYS, hourText, repeatText, type CardRepeat, type RepeatEvery } from "@/lib/powerups";

const EVERY: { value: RepeatEvery; label: string }[] = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const HOURS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: hourText(h) }));
const DAYS = Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: String(i + 1), hint: i >= 28 ? "or the month's last day" : undefined }));
const DUE = [
  { value: "", label: "No due date" },
  { value: "0", label: "Same day" },
  ...[1, 2, 3, 5, 7, 14].map((n) => ({ value: String(n), label: `${n} day${n === 1 ? "" : "s"} later` })),
];

export function RepeatPicker({ cardId, onDone, onFail }: { cardId: string; onDone: (t: string) => void; onFail: (t: string) => void }) {
  const router = useRouter();
  const [loaded, setLoaded] = useState(false);
  const [existing, setExisting] = useState<CardRepeat | null>(null);
  const [every, setEvery] = useState<RepeatEvery>("week");
  const [weekdays, setWeekdays] = useState<number[]>([1]);
  const [monthDay, setMonthDay] = useState(1);
  const [hour, setHour] = useState(9);
  const [due, setDue] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    let live = true;
    void loadCardRepeat(cardId).then((r) => {
      if (!live) return;
      if (r) {
        setExisting(r);
        setEvery(r.every);
        if (r.weekdays.length) setWeekdays(r.weekdays);
        if (r.monthDay) setMonthDay(r.monthDay);
        setHour(r.hour);
        setDue(r.dueDays == null ? "" : String(r.dueDays));
      }
      setLoaded(true);
    });
    return () => { live = false; };
  }, [cardId]);

  const save = () => start(async () => {
    const r = await setCardRepeat(cardId, { every, weekdays: every === "week" ? weekdays : [], monthDay: every === "month" ? monthDay : null, hour, dueDays: due === "" ? null : Number(due) });
    if (!r.ok) { onFail(r.error); return; }
    onDone(`Repeats ${repeatText({ every, weekdays, monthDay, hour }).toLowerCase()}. Next copy: ${fmtDateTime(r.nextAt)}.`);
    router.refresh();
  });
  const stop = () => start(async () => {
    const r = await clearCardRepeat(cardId);
    if (!r.ok) { onFail(r.error); return; }
    onDone("This card no longer repeats.");
    router.refresh();
  });

  if (!loaded) return <div className="pk rp"><SkeletonRows rows={4} lines={1} label="Loading the repeat" /></div>;
  const ready = every !== "week" || weekdays.length > 0;
  return (
    <div className="pk rp">
      <div className="rp-field">
        <span className="rp-label">Every</span>
        <div className="seg rp-seg" role="radiogroup" aria-label="How often">
          {EVERY.map((o) => (
            <button key={o.value} type="button" role="radio" aria-checked={every === o.value} className={every === o.value ? "is-on" : ""}
              data-no-loader onClick={() => setEvery(o.value)}>{o.label}</button>
          ))}
        </div>
      </div>
      {every === "week" && (
        <div className="rp-field">
          <span className="rp-label">On</span>
          <div className="rp-days">
            {WEEK_ORDER.map((d) => {
              const on = weekdays.includes(d);
              return (
                <button key={d} type="button" aria-pressed={on} className={`rp-day${on ? " is-on" : ""}`} data-no-loader
                  onClick={() => setWeekdays((all) => (on ? all.filter((x) => x !== d) : [...all, d]))}>
                  {WEEKDAYS[d]}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {every === "month" && (
        <div className="rp-field">
          <span className="rp-label">Day of the month</span>
          <Select options={DAYS} value={String(monthDay)} onChange={(v) => setMonthDay(Number(v))} ariaLabel="Day of the month" size="sm" />
        </div>
      )}
      <div className="rp-two">
        <div className="rp-field">
          <span className="rp-label">At (India time)</span>
          <Select options={HOURS} value={String(hour)} onChange={(v) => setHour(Number(v))} ariaLabel="Time" size="sm" />
        </div>
        <div className="rp-field">
          <span className="rp-label">Copy is due</span>
          <Select options={DUE} value={due} onChange={setDue} ariaLabel="Due date of the copy" size="sm" />
        </div>
      </div>
      <p className="pk-note">
        {existing ? <>Next copy: <time dateTime={existing.nextAt}>{fmtDateTime(existing.nextAt)}</time>. </> : null}
        Each copy keeps the title, description, script, labels, members and checklists.
      </p>
      <div className="rp-actions">
        {existing && <button type="button" className="btn btn-light btn-sm rp-stop" disabled={pending} onClick={stop}>Stop repeating</button>}
        <span className="rp-grow" />
        <button type="button" className="btn btn-primary btn-sm" disabled={pending || !ready} onClick={save}>{existing ? "Save" : "Repeat"}</button>
      </div>
    </div>
  );
}
