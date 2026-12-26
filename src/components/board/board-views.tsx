"use client";

// Board views (owner, 2026-12-19), like Trello Premium: the same cards seen as
// a Board (lists), a Table, a Timeline or a Dashboard. The view lives in the
// address (?view=table) so it can be shared and survives a reload. Opening a
// card keeps the view (?view=table&card=12).
import Link from "next/link";
import { useFlip } from "@/lib/use-drag-sort";
import { CountUp } from "@/components/ui/count-up";
import { useEffect, useMemo, useRef, useState } from "react";
import { Avatar } from "@/components/brand";
import { IconBoards, IconCalendar, IconCheck, IconChevron, IconClock, IconAlert, IconListView, IconGridView } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { IconButton } from "@/components/ui/core/icon-button";
import { Menu, MenuItem } from "@/components/ui/core/menu";
import { Tabs } from "@/components/ui/core/tabs";
import { TooltipGroup } from "@/components/ui/core/tooltip";
import { istParts } from "@/lib/due";
import { LABEL_COLORS, type BoardLabel } from "@/lib/labels";
import { cardCode } from "@/lib/card-code";
import { LabelChip } from "./card-labels";
import type { LBCard, LBList } from "./live-board";
import type { BoardView } from "@/lib/board-view";

export const VIEWS: { id: BoardView; name: string; note: string; icon: React.ReactNode }[] = [
  { id: "board", name: "Board", note: "Lists and cards", icon: <IconBoards size={18} /> },
  { id: "table", name: "Table", note: "Every card in one sortable list", icon: <IconListView size={18} /> },
  { id: "timeline", name: "Timeline", note: "Start and due dates on a calendar line", icon: <IconCalendar size={18} /> },
  { id: "dashboard", name: "Dashboard", note: "Counts by list, person, label and due date", icon: <IconGridView size={18} /> },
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
  const cur = VIEWS.find((v) => v.id === view) ?? VIEWS[0];
  return (
    <Menu label="Views" trigger={
      <button type="button" className="bd-view" aria-label={`View: ${cur.name}`}>{cur.icon}<span>{cur.name}</span><IconChevron size={16} className="bd-caret" /></button>
    }>
      {VIEWS.map((v) => (
        <MenuItem key={v.id} radio checked={v.id === view} icon={v.icon} note={v.note} href={v.id === "board" ? `/b/${code}` : `/b/${code}?view=${v.id}`}>{v.name}</MenuItem>
      ))}
    </Menu>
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
const cardsText = (n: number) => `${n} card${n === 1 ? "" : "s"}`;

function Empty({ text }: { text: string }) {
  return <div className="bd-empty"><p>{text}</p></div>;
}
function PanelHead({ title, count, children }: { title: string; count: number; children?: React.ReactNode }) {
  return <header className="bd-panel-head"><h2>{title}</h2><span className="bd-count">{count}</span>{children && <div className="bd-panel-end">{children}</div>}</header>;
}

// ---------------------------------------------------------------- Table
type SortKey = "card" | "list" | "start" | "due" | "checks";
type Sort = { key: SortKey; up: boolean };

function SortHead({ k, sort, onSort, children }: { k: SortKey; sort: Sort; onSort: (s: Sort) => void; children: React.ReactNode }) {
  const on = sort.key === k;
  return (
    <th scope="col" aria-sort={on ? (sort.up ? "ascending" : "descending") : "none"}>
      <button type="button" className="bd-sort" data-on={on || undefined} data-down={(on && !sort.up) || undefined} title="Sort by this column"
        onClick={() => onSort({ key: k, up: on ? !sort.up : true })}>
        {children}<IconChevron size={16} />
      </button>
    </th>
  );
}

export function TableView({ code, lists, cards, labels, people }: ViewProps) {
  const look = useLookups({ lists, labels, people });
  const [sort, setSort] = useState<Sort>({ key: "list", up: true });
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
  // 10 Animated sorting: rows glide to their new place when the order changes
  const body = useFlip<HTMLTableSectionElement>(rows.map((c) => c.id).join("|"));

  const head = { sort, onSort: setSort };
  if (cards.length === 0) return <Empty text="No cards on this board yet." />;
  return (
    <section className="bd-panel" aria-label="All cards">
      <PanelHead title="All cards" count={cards.length} />
      <div className="bd-scroll">
        <table className="bd-table">
          <thead>
            <tr>
              <SortHead k="card" {...head}>Card</SortHead><SortHead k="list" {...head}>List</SortHead><th scope="col">Labels</th><th scope="col">Members</th>
              <SortHead k="start" {...head}>Start</SortHead><SortHead k="due" {...head}>Due</SortHead><SortHead k="checks" {...head}>Checklist</SortHead>
            </tr>
          </thead>
          <tbody ref={body}>
            {rows.map((c) => {
              const list = look.list.get(c.listId);
              const st = statusOf(c, list?.kind === "done");
              const [done, all] = c.counts.checks;
              return (
                <tr key={c.id} data-sort-id={c.id}>
                  <td>
                    <Link href={cardHref(code, "table", c.number)} scroll={false} className="bd-table-card">
                      <span className="bd-code">{cardCode(code, c.number)}</span>
                      <span className="bd-table-title">{c.title}</span>
                      {c.complete && <IconCheck size={16} />}
                    </Link>
                  </td>
                  <td><span className="bd-chip">{list?.name ?? ""}</span></td>
                  <td>
                    <span className="bd-chips">
                      {c.labelIds.map((id) => look.label.get(id)).filter((l): l is BoardLabel => Boolean(l)).map((l) => <LabelChip key={l.id} name={l.name} color={l.color} />)}
                    </span>
                  </td>
                  <td>
                    <span className="bd-chips">
                      {c.memberIds.map((id) => look.person.get(id)).filter((n): n is string => Boolean(n)).map((n) => <Avatar key={n} name={n} size={24} />)}
                    </span>
                  </td>
                  <td>{c.start ? fmtKey(dayKey(c.start)) : <span className="bd-nil">-</span>}</td>
                  <td>{c.due ? <span className="bd-chip" data-tone={st}>{fmtKey(dayKey(c.due))}</span> : <span className="bd-nil">-</span>}</td>
                  <td>{all ? <span className="bd-checks" data-full={done === all || undefined}><span className="bd-meter"><i style={{ width: `${Math.round((done / all) * 100)}%` }} /></span>{done}/{all}</span> : <span className="bd-nil">-</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Timeline
const SPANS = [{ days: 14, name: "2 weeks", w: 56 }, { days: 28, name: "4 weeks", w: 36 }, { days: 84, name: "12 weeks", w: 16 }];
const SPAN_TABS = SPANS.map((s, i) => ({ value: String(i), label: s.name }));
export function TimelineView({ code, lists, cards, labels }: ViewProps) {
  const look = useLookups({ lists, labels, people: [] });
  const today = todayKey();
  const monday = (k: string) => { const ms = keyToMs(k); const wd = (new Date(ms).getUTCDay() + 6) % 7; return ms - wd * DAY; };
  const [span, setSpan] = useState(1);
  const { days, w: minW } = SPANS[span];
  // days stretch to fill the panel; they never get narrower than the zoom's size
  const scroller = useRef<HTMLDivElement>(null);
  const [boxW, setBoxW] = useState(0);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBoxW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const nameW = boxW && boxW < 700 ? 150 : 240;
  const w = Math.max(minW, boxW ? Math.floor((boxW - nameW - 2) / days) : minW);
  const [from, setFrom] = useState(() => monday(today) - 7 * DAY);
  const keys = useMemo(() => Array.from({ length: days }, (_, i) => msToKey(from + i * DAY)), [from, days]);
  const first = keys[0], last = keys[keys.length - 1];

  const dated = cards.filter((c) => c.start || c.due);
  const undated = cards.length - dated.length;
  const groups = lists.map((l) => ({ list: l, cards: dated.filter((c) => c.listId === l.id).sort((a, b) => (a.start ?? a.due ?? "").localeCompare(b.start ?? b.due ?? "")) })).filter((g) => g.cards.length);

  const shift = (n: number) => setFrom((f) => f + n * DAY);
  const todayIdx = keys.indexOf(today);

  return (
    <section className="bd-panel" aria-label="Timeline">
      <PanelHead title="Timeline" count={dated.length}>
        <TooltipGroup>
          <strong className="bd-tl-range">{fmtKey(first)} to {fmtKey(last)}</strong>
          <IconButton label="Earlier" icon={<IconChevron size={16} className="bd-back" />} onClick={() => shift(-Math.max(7, days / 2))} />
          <Button size="sm" onClick={() => setFrom(monday(today) - 7 * DAY)}>Today</Button>
          <IconButton label="Later" icon={<IconChevron size={16} />} onClick={() => shift(Math.max(7, days / 2))} />
        </TooltipGroup>
        <Tabs size="sm" label="Zoom" value={String(span)} onChange={(v) => setSpan(Number(v))} items={SPAN_TABS} />
      </PanelHead>

      {groups.length === 0 ? <p className="bd-panel-none">No card has a start or due date yet. Add dates on a card to see it here.</p> : (
        <div className="bd-scroll" ref={scroller}>
          <div className="bd-tl" style={{ "--days": days, "--dw": `${w}px`, "--namew": `${nameW}px` } as React.CSSProperties}>
            <div className="bd-tl-corner">Card</div>
            <div className="bd-tl-head">
              {keys.map((k) => {
                const d = new Date(keyToMs(k));
                const wd = d.getUTCDay();
                const showNum = w >= 30 || wd === 1;
                return (
                  <span key={k} className="bd-tl-day" data-today={k === today || undefined} data-weekend={wd === 0 || wd === 6 || undefined} title={fmtKey(k)}>
                    {showNum && <><em>{w >= 30 ? "MTWTFSS"[(wd + 6) % 7] : SHORT.format(d).split(" ")[1]}</em>{d.getUTCDate()}</>}
                  </span>
                );
              })}
            </div>
            {groups.map((g) => (
              <div key={g.list.id} className="bd-tl-group" role="rowgroup">
                <div className="bd-tl-list">{g.list.name}<span className="bd-count">{g.cards.length}</span></div>
                <div className="bd-tl-fill" />
                {g.cards.map((c) => {
                  const s = dayKey(c.start ?? c.due!);
                  const e = dayKey(c.due ?? c.start!);
                  const a = Math.round((keyToMs(s < e ? s : e) - from) / DAY);
                  const b = Math.round((keyToMs(s < e ? e : s) - from) / DAY);
                  const inView = b >= 0 && a < days;
                  const st = statusOf(c, g.list.kind === "done");
                  const label = c.labelIds.map((id) => look.label.get(id)).find((l) => l && hexOf(l.color));
                  return (
                    <div key={c.id} className="bd-tl-row">
                      <Link href={cardHref(code, "timeline", c.number)} scroll={false} className="bd-tl-name" title={c.title}>
                        <span className="bd-code">{cardCode(code, c.number)}</span><span>{c.title}</span>
                      </Link>
                      <div className="bd-tl-track">
                        {todayIdx >= 0 && <i className="bd-tl-now" style={{ left: `calc(${todayIdx} * var(--dw) + var(--dw) / 2)` }} />}
                        {inView ? (
                          <Link href={cardHref(code, "timeline", c.number)} scroll={false}
                            className={`bd-tl-bar${label ? ` lc-${label.color}` : ""}`} data-state={st} data-point={a === b || undefined} data-cut-start={a < 0 || undefined} data-cut-end={b >= days || undefined}
                            style={{ left: `calc(${Math.max(0, a)} * var(--dw))`, "--barw": `calc(${Math.min(days, b + 1) - Math.max(0, a)} * var(--dw))` } as React.CSSProperties}
                            title={`${c.title}\n${c.start ? `Start ${fmtKey(dayKey(c.start))}` : ""}${c.start && c.due ? " · " : ""}${c.due ? `Due ${fmtKey(dayKey(c.due))}` : ""} · ${STATUS_NAME[st]}`}>
                            <span>{c.title}</span>
                          </Link>
                        ) : (
                          <span className="bd-tl-off">{b < 0 ? `Ended ${fmtKey(e)}` : `Starts ${fmtKey(s)}`}</span>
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
      {undated > 0 && <p className="bd-panel-foot">{undated} card{undated === 1 ? " has" : "s have"} no dates and {undated === 1 ? "is" : "are"} not shown.</p>}
    </section>
  );
}

// ---------------------------------------------------------------- Dashboard
function Bars({ title, rows, total }: { title: string; rows: { key: string; name: string; n: number; color?: string; tone?: string }[]; total: number }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <section className="bd-panel" aria-label={title}>
      <PanelHead title={title} count={rows.length} />
      {rows.length === 0 ? <p className="bd-panel-none">Nothing to show yet.</p> : (
        <ul className="bd-bars">
          {rows.map((r) => (
            <li key={r.key} title={`${r.name}: ${cardsText(r.n)} (${total ? Math.round((r.n / total) * 100) : 0}%)`}>
              <span className="bd-bars-name">{r.color && <i style={{ background: r.color }} />}<span>{r.name}</span></span>
              <span className="bd-meter" data-tone={r.tone}><i style={{ width: `${(r.n / max) * 100}%`, background: r.color }} /></span>
              <span className="bd-bars-n">{r.n}</span>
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
  const byDue = (["overdue", "soon", "later", "none", "done"] as Status[]).map((s) => ({ key: s, name: STATUS_NAME[s], n: count(s), tone: s })).filter((r) => r.n > 0);

  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  const tiles: { name: string; n: number; icon: React.ReactNode; tone?: Status; note: string }[] = [
    { name: "Cards", n: total, icon: <IconBoards size={18} />, tone: undefined, note: `in ${lists.length} list${lists.length === 1 ? "" : "s"}` },
    { name: "Done", n: count("done"), icon: <IconCheck size={18} />, tone: "done", note: `${pct(count("done"))}% of cards` },
    { name: "Overdue", n: count("overdue"), icon: <IconAlert size={18} />, tone: "overdue", note: `${pct(count("overdue"))}% of cards` },
    { name: "Due this week", n: count("soon"), icon: <IconClock size={18} />, tone: "soon", note: `${pct(count("soon"))}% of cards` },
  ];

  if (total === 0) return <Empty text="No cards on this board yet." />;
  return (
    <div className="bd-dash">
      <div className="bd-tiles">
        {tiles.map((t) => (
          <div key={t.name} className="bd-tile" data-tone={t.tone}>
            <span className="bd-tile-icon" aria-hidden="true">{t.icon}</span>
            <div>
              <span className="bd-tile-name">{t.name}</span>
              <strong><CountUp value={t.n} /></strong>
              <span className="bd-tile-note">{t.note}</span>
            </div>
            <span className="bd-meter" data-tone={t.tone} aria-hidden="true"><i style={{ width: `${pct(t.n)}%` }} /></span>
          </div>
        ))}
      </div>
      {/* Two columns that fill up on their own, so a short box never gets stretched to a
          tall neighbour. When both end at nearly the same height, the bottoms line up. */}
      <div className="bd-charts" data-even={Math.abs(byList.length + byPerson.length - byDue.length - byLabel.length) <= 2 || undefined}>
        <div>
          <Bars title="Cards per list" rows={byList} total={total} />
          <Bars title="Cards per member" rows={byPerson} total={total} />
        </div>
        <div>
          <Bars title="Cards per due date" rows={byDue} total={total} />
          <Bars title="Cards per label" rows={byLabel} total={total} />
        </div>
      </div>
    </div>
  );
}
