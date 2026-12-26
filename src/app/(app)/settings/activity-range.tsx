"use client";

// Time frame for the Activity tab: last 7 / 30 / 90 days, all time, or a
// custom from–to range. The choice lives in the address (?range= or
// ?from=&to=), so the page loads the right rows on the server.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconCalendar, IconDropdown } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { Popover } from "@/components/ui/core/popover";
import { Row } from "@/components/ui/core/row";

const PRESETS: [string, string][] = [["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"], ["all", "All time"]];

export function ActivityRange({ range, from, to, label }: { range: string; from: string; to: string; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(from);
  const [t, setT] = useState(to);
  const today = new Date().toISOString().slice(0, 10);
  const go = (q: string) => { setOpen(false); router.push(`/settings?tab=activity&${q}`, { scroll: false }); };
  const customOk = Boolean(f && t && f <= t);

  return (
    <Popover title="Time frame" size="sm" align="end" open={open} onOpenChange={setOpen}
      trigger={<Button size="md" icon={<IconCalendar size={16} />} iconEnd={<IconDropdown size={16} />}>{label}</Button>}
      footer={<Button kind="primary" size="md" full disabled={!customOk} onClick={() => go(`from=${f}&to=${t}`)}>Apply custom range</Button>}>
      <div className="ad-range">
        {PRESETS.map(([v, name]) => <Row key={v} checked={!from && range === v} onClick={() => go(`range=${v}`)}>{name}</Row>)}
      </div>
      <div className="ad-dates">
        <label className="ui-field"><span>From</span><input className="ui-input" type="date" value={f} max={t || today} onChange={(e) => setF(e.target.value)} /></label>
        <label className="ui-field"><span>To</span><input className="ui-input" type="date" value={t} min={f || undefined} max={today} onChange={(e) => setT(e.target.value)} /></label>
      </div>
    </Popover>
  );
}
