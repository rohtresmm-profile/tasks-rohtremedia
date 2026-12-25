// Profile → activity summary, like OpenRouter's profile (2026-12-25): a few
// numbers and a year of daily activity as a grid (one square a day, darker
// red = more actions). Server component; each square has a hover title.
import Link from "next/link";
import { IconChevron } from "@/components/icons";
import { CountUp } from "@/components/ui/count-up";

const DAY = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function ProfileSummary({ times }: { times: string[] }) {
  // count actions per local day
  const perDay = new Map<string, number>();
  for (const t of times) { const k = key(new Date(t)); perDay.set(k, (perDay.get(k) ?? 0) + 1); }

  // 53 weeks ending this week; rows Monday..Sunday
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const monOffset = (today.getDay() + 6) % 7;
  const start = new Date(today.getTime() - (52 * 7 + monOffset) * DAY);
  const days: { k: string; d: Date; n: number; future: boolean }[] = [];
  for (let i = 0; i < 53 * 7; i++) {
    const d = new Date(start.getTime() + i * DAY);
    const k = key(d);
    days.push({ k, d, n: perDay.get(k) ?? 0, future: d > today });
  }
  const max = Math.max(1, ...days.map((x) => x.n));
  const level = (n: number) => (n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4)));

  // numbers
  const past = days.filter((x) => !x.future);
  let best = 0, run = 0;
  for (const x of past) { run = x.n ? run + 1 : 0; best = Math.max(best, run); }
  const total = past.reduce((s, x) => s + x.n, 0);
  const last7 = past.slice(-7).reduce((s, x) => s + x.n, 0);
  const activeDays = past.filter((x) => x.n).length;

  // month labels: the first week whose Monday falls in a new month
  const months: { col: number; label: string }[] = [];
  for (let w = 0; w < 53; w++) {
    const m = days[w * 7].d.getMonth();
    if (w === 0 || m !== days[(w - 1) * 7].d.getMonth()) months.push({ col: w + 1, label: MONTHS[m] });
  }
  if (months.length > 1 && months[1].col - months[0].col < 3) months.shift();

  const stats: [string, number, string][] = [
    ["Last 7 days", last7, last7 === 1 ? "action" : "actions"],
    ["Longest streak", best, best === 1 ? "day" : "days"],
    ["Active days", activeDays, "in 12 months"],
    ["Total", total, total === 1 ? "action" : "actions"],
  ];

  return (
    <section className="ps">
      <header className="ps-head">
        <h3>Your activity</h3>
        <Link href="/settings?tab=activity" className="ps-more" transitionTypes={["nav-forward"]}>View full activity <IconChevron size={14} /></Link>
      </header>
      <dl className="ps-stats">
        {stats.map(([label, n, unit]) => (
          <div key={label}><dt>{label}</dt><dd><CountUp value={n} /> <small>{unit}</small></dd></div>
        ))}
      </dl>
      <div className="ps-map" role="img" aria-label={`${total} actions on ${activeDays} days in the last 12 months`}>
        <div className="ps-months" aria-hidden="true">
          {months.map((m) => <span key={`${m.col}-${m.label}`} style={{ gridColumn: `${m.col} / span 4` }}>{m.label}</span>)}
        </div>
        <div className="ps-days" aria-hidden="true"><span>M</span><span /><span>W</span><span /><span>F</span><span /><span /></div>
        <div className="ps-grid" aria-hidden="true">
          {days.map((x) => (
            <i key={x.k} className={x.future ? "is-future" : `l${level(x.n)}`}
              title={x.future ? undefined : `${x.n} ${x.n === 1 ? "action" : "actions"} · ${x.d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}`} />
          ))}
        </div>
      </div>
      <p className="ps-legend" aria-hidden="true">Less <i className="l0" /><i className="l1" /><i className="l2" /><i className="l3" /><i className="l4" /> More</p>
    </section>
  );
}
