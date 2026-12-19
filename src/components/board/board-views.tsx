"use client";

// Board views (owner, 2026-12-19), like Trello Premium: the same cards seen as
// a Board (lists), a Table, a Timeline or a Dashboard. The view lives in the
// address (?view=table) so it can be shared and survives a reload. Opening a
// card keeps the view (?view=table&card=12).
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { IconBoards, IconCalendar, IconCheck, IconChevron, IconClock, IconAlert, IconListView, IconGridView } from "@/components/icons";
import { Popover } from "@/components/ui/popover";
import { istParts } from "@/lib/due";
import { LABEL_COLORS, type BoardLabel } from "@/lib/labels";
import { cardCode } from "@/lib/card-code";
import type { LBCard, LBList } from "./live-board";
import type { BoardView } from "@/lib/board-view";

export const VIEWS: { id: BoardView; name: string; note: string; icon: React.ReactNode }[] = [
  { id: "board", name: "Board", note: "Lists and cards", icon: <IconBoards size={16} /> },
  { id: "table", name: "Table", note: "Every card in one sortable list", icon: <IconListView size={16} /> },
  { id: "timeline", name: "Timeline", note: "Start and due dates on a calendar line", icon: <IconCalendar size={16} /> },
  { id: "dashboard", name: "Dashboard", note: "Counts by list, person, label and due date", icon: <IconGridView size={16} /> },
];

export type ViewCard = LBCard & { start: string | null };
type ViewProps = { code: string; lists: LBList[]; cards: ViewCard[]; labels: BoardLabel[]; people: { id: string; name: string }[] };

const hexOf = (c: string) => LABEL_COLORS.find((l) => l.id === c)?.hex ?? "";
const dayKey = (iso: string) => istParts(iso).date; // YYYY-MM-DD in India time, like the rest of the app
const todayKey = () => dayKey(new Date().toISOString());
const keyToMs = (k: string) => { const [y, m, d] = k.split("-").map(Number); return Date.UTC(y, m - 1, d); };
const msToKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const DAY = 86_400_000;
const SHORT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const fmtKey = (k: string) => SHORT.format(new Date(keyToMs(k)));

type Status = "done" | "overdue" | "soon" | "later" | "none";
function statusOf(c: ViewCard, inDone: boolean, now = Date.now()): Status {
  if (c.complete || inDone) return "done";
  if (!c.due) return "none";
  const t = new Date(c.due).getTime();
  if (t < now) return "overdue";
  if (t - now < 7 * DAY) return "soon";
  return "later";
}
const STATUS_NAME: Record<Status, string> = { done: "Done", overdue: "Overdue", soon: "Due this week", later: "Due later", none: "No due date" };

// ---------------------------------------------------------------- switcher (in the board bar)
export function ViewSwitch({ code, view }: { code: string; view: BoardView }) {
  const btn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const cur = VIEWS.find((v) => v.id === view) ?? VIEWS[0];
  return (
    <>
      <button ref={btn} type="button" className="bar-btn bv-switch" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)} title="Switch view">
        {cur.icon}<span>{cur.name}</span><IconChevron size={14} />
      </button>
      {open && (
        <Popover anchor={btn.current} onClose={() => setOpen(false)} title="Views" width={300}>
          <div className="bv-menu">
            {VIEWS.map((v) => (
              <Link key={v.id} href={v.id === "board" ? `/b/${code}` : `/b/${code}?view=${v.id}`} className={`bv-item${v.id === view ? " is-on" : ""}`}
                aria-current={v.id === view ? "page" : undefined} onClick={() => setOpen(false)}>
                <span className="bv-ico">{v.icon}</span>
                <span className="bv-text"><strong>{v.name}</strong><span>{v.note}</span></span>
                {v.id === view && <IconCheck size={16} />}
              </Link>
            ))}
          </div>
        </Popover>
      )}
    </>
  );
}

// ---------------------------------------------------------------- shared bits
function useLookups({ lists, labels, people }: Pick<ViewProps, "lists" | "labels" | "people">) {
  return useMemo(() => ({
    list: new Map(lists.map((l) => [l.id, l])),
    label: new Map(labels.map((l) => [l.id, l])),
    person: new Map(people.map((p) => [p.id, p.name])),
    listOrder: new Map(lists.map((l, i) => [l.id, i])),
  }), [lists, labels, people]);
}
const cardHref = (code: string, view: BoardView, n: number) => `/b/${code}?view=${view}&card=${n}`;
const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

function Empty({ text }: { text: string }) {
  return <div className="bv-empty">{text}</div>;
}

// ---------------------------------------------------------------- Table
type SortKey = "card" | "list" | "start" | "due" | "checks";
export function TableView({ code, lists, cards, labels, people }: ViewProps) {
  const look = useLookups({ lists, labels, people });
  const [sort, setSort] = useState<{ key: SortKey; up: boolean }>({ key: "list", up: true });
  const rows = useMemo(() => {
    const val = (c: ViewCard): string | number => {
      switch (sort.key) {
        case "card": return c.number;
        case "list": return (look.listOrder.get(c.listId) ?? 0) * 1e6 + c.position;
        case "start": return c.start ? new Date(c.start).getTime() : Infinity;
        case "due": return c.due ? new Date(c.due).getTime() : Infinity;
        case "checks": return c.counts.checks[1] ? c.counts.checks[0] / c.counts.checks[1] : -1;
      }
    };
    return [...cards].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x === y) return a.number - b.number;
      if (x === Infinity) return 1; if (y === Infinity) return -1; // empty dates always last
      return (x < y ? -1 : 1) * (sort.up ? 1 : -1);
    });
  }, [cards, sort, look]);

  const Th = ({ k, children }: { k: SortKey; children: React.ReactNode }) => (
    <th aria-sort={sort.key === k ? (sort.up ? "ascending" : "descending") : "none"}>
      <button type="button" className={`bv-sort${sort.key === k ? " is-on" : ""}${sort.key === k && !sort.up ? " is-down" : ""}`}
        onClick={() => setSort((s) => ({ key: k, up: s.key === k ? !s.up : true }))}>
        {children}<IconChevron size={12} />
      </button>
    </th>
  );

  if (cards.length === 0) return <Empty text="No cards on this board yet." />;
  return (
    <div className="bv-wrap">
      <div className="bv-card table-wrap">
        <table className="table bv-table">
          <thead>
            <tr>
              <Th k="card">Card</Th><Th k="list">List</Th><th>Labels</th><th>Members</th>
              <Th k="start">Start</Th><Th k="due">Due</Th><Th k="checks">Checklist</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const list = look.list.get(c.listId);
              const st = statusOf(c, list?.kind === "done");
              const [done, all] = c.counts.checks;
              return (
                <tr key={c.id}>
                  <td className="bv-title">
                    <Link href={cardHref(code, "table", c.number)} scroll={false}>
                      <span className="bv-code">{cardCode(code, c.number)}</span>
                      <span className="bv-name">{c.complete && <IconCheck size={14} />}{c.title}</span>
                    </Link>
                  </td>
                  <td><span className="bv-list">{list?.name ?? ""}</span></td>
                  <td>
                    <span className="bv-labels">
                      {c.labelIds.map((id) => look.label.get(id)).filter(Boolean).map((l) => (
                        <span key={l!.id} className="bv-label" style={{ "--lc": hexOf(l!.color) || "var(--surface-3, #e4e4e7)" } as React.CSSProperties}>{l!.name || "\u00a0"}</span>
                      ))}
                    </span>
                  </td>
                  <td>
                    <span className="bv-people">
                      {c.memberIds.map((id) => look.person.get(id)).filter(Boolean).map((n) => <span key={n} className="bv-av" title={n}>{initials(n!)}</span>)}
                    </span>
                  </td>
                  <td className="bv-date">{c.start ? fmtKey(dayKey(c.start)) : <span className="bv-none">-</span>}</td>
                  <td className="bv-date">{c.due ? <span className={`bv-due is-${st}`}>{fmtKey(dayKey(c.due))}</span> : <span className="bv-none">-</span>}</td>
                  <td>{all ? <span className="bv-checks"><i style={{ width: `${Math.round((done / all) * 100)}%` }} /><span>{done}/{all}</span></span> : <span className="bv-none">-</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="bv-foot">{cards.length} card{cards.length === 1 ? "" : "s"}. Click a column name to sort.</p>
    </div>
  );
}

// ---------------------------------------------------------------- Timeline
const SPANS = [{ days: 14, name: "2 weeks", w: 56 }, { days: 28, name: "4 weeks", w: 36 }, { days: 84, name: "12 weeks", w: 16 }];
export function TimelineView({ code, lists, cards, labels }: ViewProps) {
  const look = useLookups({ lists, labels, people: [] });
  const today = todayKey();
  const monday = (k: string) => { const ms = keyToMs(k); const wd = (new Date(ms).getUTCDay() + 6) % 7; return ms - wd * DAY; };
  const [span, setSpan] = useState(1);
  const { days, w } = SPANS[span];
  const [from, setFrom] = useState(() => monday(today) - 7 * DAY);
  const keys = useMemo(() => Array.from({ length: days }, (_, i) => msToKey(from + i * DAY)), [from, days]);
  const first = keys[0], last = keys[keys.length - 1];

  const dated = cards.filter((c) => c.start || c.due);
  const undated = cards.length - dated.length;
  const groups = lists.map((l) => ({ list: l, cards: dated.filter((c) => c.listId === l.id).sort((a, b) => (a.start ?? a.due ?? "").localeCompare(b.start ?? b.due ?? "")) })).filter((g) => g.cards.length);

  const shift = (n: number) => setFrom((f) => f + n * DAY);
  const todayIdx = keys.indexOf(today);

  return (
    <div className="bv-wrap">
      <div className="bv-tools">
        <div className="bv-nav">
          <button type="button" className="btn btn-light btn-sm" onClick={() => shift(-Math.max(7, days / 2))} aria-label="Earlier"><IconChevron size={14} className="bv-left" /></button>
          <button type="button" className="btn btn-light btn-sm" onClick={() => setFrom(monday(today) - 7 * DAY)}>Today</button>
          <button type="button" className="btn btn-light btn-sm" onClick={() => shift(Math.max(7, days / 2))} aria-label="Later"><IconChevron size={14} className="bv-right" /></button>
          <strong className="bv-range">{fmtKey(first)} to {fmtKey(last)}</strong>
        </div>
        <div className="bv-seg" role="group" aria-label="Zoom">
          {SPANS.map((s, i) => <button key={s.days} type="button" className={i === span ? "is-on" : ""} aria-pressed={i === span} onClick={() => setSpan(i)}>{s.name}</button>)}
        </div>
      </div>

      {groups.length === 0 ? <Empty text="No card has a start or due date yet. Add dates on a card to see it here." /> : (
        <div className="bv-card bv-tl-scroll">
          <div className="bv-tl" style={{ "--days": days, "--dw": `${w}px` } as React.CSSProperties}>
            <div className="bv-tl-corner">Card</div>
            <div className="bv-tl-head">
              {keys.map((k) => {
                const d = new Date(keyToMs(k));
                const wd = d.getUTCDay();
                const showNum = w >= 30 || wd === 1;
                return (
                  <span key={k} className={`bv-tl-day${k === today ? " is-today" : ""}${wd === 0 || wd === 6 ? " is-weekend" : ""}`} title={fmtKey(k)}>
                    {showNum && <><em>{w >= 30 ? "MTWTFSS"[(wd + 6) % 7] : SHORT.format(d).split(" ")[1]}</em>{d.getUTCDate()}</>}
                  </span>
                );
              })}
            </div>
            {groups.map((g) => (
              <div key={g.list.id} className="bv-tl-group" role="rowgroup">
                <div className="bv-tl-list">{g.list.name}<span>{g.cards.length}</span></div>
                <div className="bv-tl-listfill" />
                {g.cards.map((c) => {
                  const s = dayKey(c.start ?? c.due!);
                  const e = dayKey(c.due ?? c.start!);
                  const a = Math.round((keyToMs(s < e ? s : e) - from) / DAY);
                  const b = Math.round((keyToMs(s < e ? e : s) - from) / DAY);
                  const inView = b >= 0 && a < days;
                  const st = statusOf(c, g.list.kind === "done");
                  const label = c.labelIds.map((id) => look.label.get(id)).find((l) => l && hexOf(l.color));
                  return (
                    <div key={c.id} className="bv-tl-row">
                      <Link href={cardHref(code, "timeline", c.number)} scroll={false} className="bv-tl-name" title={c.title}>
                        <span className="bv-code">{cardCode(code, c.number)}</span>{c.title}
                      </Link>
                      <div className="bv-tl-track">
                        {todayIdx >= 0 && <i className="bv-tl-now" style={{ left: `calc(${todayIdx} * var(--dw) + var(--dw) / 2)` }} />}
                        {inView ? (
                          <Link href={cardHref(code, "timeline", c.number)} scroll={false}
                            className={`bv-tl-bar is-${st}${a === b ? " is-point" : ""}${a < 0 ? " is-cut-start" : ""}${b >= days ? " is-cut-end" : ""}`}
                            style={{ left: `calc(${Math.max(0, a)} * var(--dw))`, width: `calc(${Math.min(days, b + 1) - Math.max(0, a)} * var(--dw))`, "--bar": label ? hexOf(label.color) : undefined } as React.CSSProperties}
                            title={`${c.title}\n${c.start ? `Start ${fmtKey(dayKey(c.start))}` : ""}${c.start && c.due ? " · " : ""}${c.due ? `Due ${fmtKey(dayKey(c.due))}` : ""} · ${STATUS_NAME[st]}`}>
                            <span>{c.title}</span>
                          </Link>
                        ) : (
                          <span className="bv-tl-off">{b < 0 ? `Ended ${fmtKey(e)}` : `Starts ${fmtKey(s)}`}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
      {undated > 0 && <p className="bv-foot">{undated} card{undated === 1 ? " has" : "s have"} no dates and {undated === 1 ? "is" : "are"} not shown.</p>}
    </div>
  );
}

// ---------------------------------------------------------------- Dashboard
function Bars({ title, rows, total }: { title: string; rows: { key: string; name: string; n: number; color?: string }[]; total: number }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <section className="bv-card bv-chart" aria-label={title}>
      <h3>{title}</h3>
      {rows.length === 0 ? <p className="bv-none">Nothing to show yet.</p> : (
        <ul className="bv-bars">
          {rows.map((r) => (
            <li key={r.key} title={`${r.name}: ${r.n} card${r.n === 1 ? "" : "s"} (${total ? Math.round((r.n / total) * 100) : 0}%)`}>
              <span className="bv-bar-name">{r.color && <i style={{ background: r.color }} />}{r.name}</span>
              <span className="bv-bar-track"><span className="bv-bar" style={{ width: `${(r.n / max) * 100}%` }} /></span>
              <span className="bv-bar-n">{r.n}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function DashboardView({ lists, cards, labels, people }: ViewProps) {
  const look = useLookups({ lists, labels, people });
  const now = Date.now();
  const st = cards.map((c) => statusOf(c, look.list.get(c.listId)?.kind === "done", now));
  const count = (s: Status) => st.filter((x) => x === s).length;
  const total = cards.length;

  const byList = lists.map((l) => ({ key: l.id, name: l.name, n: cards.filter((c) => c.listId === l.id).length }));
  const byPerson = [
    ...people.map((p) => ({ key: p.id, name: p.name, n: cards.filter((c) => c.memberIds.includes(p.id)).length })).filter((r) => r.n > 0).sort((a, b) => b.n - a.n),
    { key: "none", name: "No one", n: cards.filter((c) => c.memberIds.length === 0).length },
  ].filter((r) => r.n > 0);
  const byLabel = labels.map((l) => ({ key: l.id, name: l.name || "No name", n: cards.filter((c) => c.labelIds.includes(l.id)).length, color: hexOf(l.color) || undefined }))
    .filter((r) => r.n > 0).sort((a, b) => b.n - a.n);
  const byDue = (["overdue", "soon", "later", "none", "done"] as Status[]).map((s) => ({ key: s, name: STATUS_NAME[s], n: count(s) })).filter((r) => r.n > 0);

  const tiles: { name: string; n: number; icon: React.ReactNode; tone: string }[] = [
    { name: "Cards", n: total, icon: <IconBoards size={18} />, tone: "" },
    { name: "Done", n: count("done"), icon: <IconCheck size={18} />, tone: "is-good" },
    { name: "Overdue", n: count("overdue"), icon: <IconAlert size={18} />, tone: count("overdue") ? "is-bad" : "" },
    { name: "Due this week", n: count("soon"), icon: <IconClock size={18} />, tone: "" },
  ];

  if (total === 0) return <Empty text="No cards on this board yet." />;
  return (
    <div className="bv-wrap">
      <div className="bv-tiles">
        {tiles.map((t) => (
          <div key={t.name} className={`bv-card bv-tile ${t.tone}`}>
            <span className="bv-tile-ico">{t.icon}</span>
            <strong>{t.n}</strong>
            <span>{t.name}</span>
          </div>
        ))}
      </div>
      <div className="bv-charts">
        <Bars title="Cards per list" rows={byList} total={total} />
        <Bars title="Cards per due date" rows={byDue} total={total} />
        <Bars title="Cards per member" rows={byPerson} total={total} />
        <Bars title="Cards per label" rows={byLabel} total={total} />
      </div>
    </div>
  );
}
