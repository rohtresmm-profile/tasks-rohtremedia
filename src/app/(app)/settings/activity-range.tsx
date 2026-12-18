"use client";

// Time frame for the Activity tab: last 7 / 30 / 90 days, all time, or a
// custom from–to range. The choice lives in the address (?range= or
// ?from=&to=), so the page loads the right rows on the server.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Popover } from "@/components/ui/popover";
import { IconCalendar, IconCheck, IconChevron } from "@/components/icons";

const PRESETS: [string, string][] = [["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"], ["all", "All time"]];

export function ActivityRange({ range, from, to, label }: { range: string; from: string; to: string; label: string }) {
  const router = useRouter();
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [f, setF] = useState(from);
  const [t, setT] = useState(to);
  const today = new Date().toISOString().slice(0, 10);
  const go = (q: string) => { setAnchor(null); router.push(`/settings?tab=activity&${q}`, { scroll: false }); };
  const customOk = Boolean(f && t && f <= t);

  return (
    <>
      <button type="button" className="btn btn-light btn-sm ar-btn" aria-haspopup="dialog" aria-expanded={Boolean(anchor)}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}>
        <IconCalendar size={15} /> {label} <IconChevron size={14} className="ar-chev" />
      </button>
      {anchor && (
        <Popover anchor={anchor} title="Time frame" width={300} align="end" onClose={() => setAnchor(null)}>
          <ul className="ar-list">
            {PRESETS.map(([v, name]) => (
              <li key={v}>
                <button type="button" className={`ar-opt${!from && range === v ? " is-on" : ""}`} onClick={() => go(`range=${v}`)}>
                  {name}{!from && range === v && <IconCheck size={15} />}
                </button>
              </li>
            ))}
          </ul>
          <div className="ar-custom">
            <p className="ar-head">Custom range</p>
            <div className="ar-dates">
              <label><span>From</span><input type="date" value={f} max={t || today} onChange={(e) => setF(e.target.value)} /></label>
              <label><span>To</span><input type="date" value={t} min={f || undefined} max={today} onChange={(e) => setT(e.target.value)} /></label>
            </div>
            <button type="button" className="btn btn-primary btn-sm ar-apply" disabled={!customOk} onClick={() => go(`from=${f}&to=${t}`)}>Apply</button>
          </div>
        </Popover>
      )}
    </>
  );
}
