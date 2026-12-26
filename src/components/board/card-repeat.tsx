"use client";

// Card repeater Power-Up (2026-12-23): the "Repeat card" popup. Sets when a
// copy of this card is made (every day, some weekdays, or a day of the
// month, at an hour, India time) and whether the copy gets a due date.
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { clearCardRepeat, loadCardRepeat, setCardRepeat } from "@/app/(app)/b/powerup-actions";
import { Button } from "@/components/ui/core/button";
import { Select } from "@/components/ui/core/select";
import { Tabs } from "@/components/ui/core/tabs";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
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

  if (!loaded) return <SkeletonRows rows={4} lines={1} label="Loading the repeat" />;
  const ready = every !== "week" || weekdays.length > 0;
  return (
    <div className="bd-form">
      <div className="ui-field">
        <span>Every</span>
        <Tabs items={EVERY} value={every} onChange={(v) => setEvery(v as RepeatEvery)} label="How often" full />
      </div>
      {every === "week" && (
        <div className="ui-field">
          <span>On</span>
          <div className="cd-days" role="group" aria-label="Days of the week">
            {WEEK_ORDER.map((d) => {
              const on = weekdays.includes(d);
              return (
                <button key={d} type="button" aria-pressed={on} data-no-loader="" onClick={() => setWeekdays((all) => (on ? all.filter((x) => x !== d) : [...all, d]))}>{WEEKDAYS[d]}</button>
              );
            })}
          </div>
        </div>
      )}
      {every === "month" && (
        <div className="ui-field">
          <span>Day of the month</span>
          <Select options={DAYS} value={String(monthDay)} onChange={(v) => setMonthDay(Number(v))} ariaLabel="Day of the month" />
        </div>
      )}
      <div className="cd-two">
        <div className="ui-field">
          <span>At (India time)</span>
          <Select options={HOURS} value={String(hour)} onChange={(v) => setHour(Number(v))} ariaLabel="Time" />
        </div>
        <div className="ui-field">
          <span>Copy is due</span>
          <Select options={DUE} value={due} onChange={setDue} ariaLabel="Due date of the copy" />
        </div>
      </div>
      <p className="ui-help">
        {existing ? <>Next copy: <time dateTime={existing.nextAt}>{fmtDateTime(existing.nextAt)}</time>. </> : null}
        Each copy keeps the title, description, script, labels, members and checklists.
      </p>
      <div className="cd-acts">
        {existing && <Button size="md" risky disabled={pending} onClick={stop}>Stop repeating</Button>}
        <Button size="md" kind="primary" disabled={pending || !ready} onClick={save}>{existing ? "Save" : "Repeat"}</Button>
      </div>
    </div>
  );
}
