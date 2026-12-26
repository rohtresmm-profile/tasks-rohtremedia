"use client";

// Month calendar of due dates (phase 4.5D). Days follow India time.
// Drag a card onto another day to move its due date (same time of day);
// click it to open the card. People who cannot edit a card see the server
// refuse the change, and the card jumps back.
import Link from "next/link";
import { SlideSwap } from "@/components/page-transition";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useMessage } from "@/components/board/use-message";
import { Button } from "@/components/ui/core/button";
import { Tooltip } from "@/components/ui/core/tooltip";
import { setDue } from "@/app/(app)/b/card-actions";
import { IconBack, IconChevron } from "@/components/icons";
import { dueState, istParts, istToIso } from "@/lib/due";

export type PlannerCard = { id: string; number: number; title: string; due: string; code: string; boardName: string; color: string; done: boolean };

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const cardCode = (code: string, n: number) => `${code}-${String(n).padStart(3, "0")}`;
const SHOW = 3; // cards shown per day before "+N more"
const STATE_NAME = { overdue: "Overdue", soon: "Due soon", later: "Upcoming", done: "Done" } as const;

export function Planner({ month, cards: initial }: { month: string; cards: PlannerCard[] }) {
  const router = useRouter();
  const [cards, setCards] = useState(initial);
  const [say, message] = useMessage();
  const [over, setOver] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set()); // days showing every card
  const [, start] = useTransition();
  useEffect(() => setCards(initial), [initial]);

  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const gridStart = new Date(first.getTime() - lead * 86_400_000);
  const weeks = Math.ceil((lead + new Date(Date.UTC(y, m, 0)).getUTCDate()) / 7);
  const days = Array.from({ length: weeks * 7 }, (_, i) => new Date(gridStart.getTime() + i * 86_400_000));
  const today = istParts(new Date().toISOString()).date;
  const prev = `${m === 1 ? y - 1 : y}-${pad(m === 1 ? 12 : m - 1)}`;
  const next = `${m === 12 ? y + 1 : y}-${pad(m === 12 ? 1 : m + 1)}`;

  const byDay = useMemo(() => {
    const map = new Map<string, PlannerCard[]>();
    for (const c of cards) {
      const d = istParts(c.due).date;
      map.set(d, [...(map.get(d) ?? []), c]);
    }
    return map;
  }, [cards]);

  function drop(day: string, id: string) {
    const card = cards.find((c) => c.id === id);
    if (!card) return;
    const { date, time } = istParts(card.due);
    if (date === day) return;
    const iso = istToIso(day, time);
    if (!iso) return;
    const before = cards;
    setCards(cards.map((c) => (c.id === id ? { ...c, due: iso } : c)));
    start(async () => {
      const r = await setDue(id, iso);
      if (!r.ok) { setCards(before); say(false, r.error); }
      else router.refresh();
    });
  }

  const go = (to: string, label: string, dir: "nav-back" | "nav-forward", icon: React.ReactNode) => (
    <Tooltip label={label} isName>
      <Link href={`/planner?m=${to}`} className="ui-icon-btn" data-size="md" data-outlined="" aria-label={label} transitionTypes={[dir]}>{icon}</Link>
    </Tooltip>
  );

  return (
    <section className="planner" aria-label="Planner">
      <header className="pg-cal-head">
        <div>
          <h1 className="pg-title">{MONTH.format(first)}</h1>
          <p>Due dates on every board you can open. Drag a card to another day to move its due date.</p>
        </div>
        <div className="pg-cal-end">
          <ul className="pg-legend" aria-label="Colours">
            {(["overdue", "soon", "later", "done"] as const).map((k) => <li key={k}><i data-state={k} aria-hidden="true" />{STATE_NAME[k]}</li>)}
          </ul>
          <nav className="pg-cal-nav" aria-label="Month">
            {go(prev, "Previous month", "nav-back", <IconBack size={18} />)}
            <Button href="/planner" size="md" transitionTypes={[today.slice(0, 7) >= ymd(first).slice(0, 7) ? "nav-forward" : "nav-back"]}>Today</Button>
            {go(next, "Next month", "nav-forward", <IconChevron size={18} />)}
          </nav>
        </div>
      </header>
      <SlideSwap k={ymd(first)}>
      <div className="pg-cal" role="grid" aria-label={MONTH.format(first)}>
        {DAYS.map((d) => <div key={d} className="pg-cal-dow" role="columnheader">{d}</div>)}
        {days.map((d) => {
          const key = ymd(d);
          const outside = d.getUTCMonth() !== m - 1;
          const list = byDay.get(key) ?? [];
          const all = open.has(key);
          const shown = all ? list : list.slice(0, SHOW);
          const weekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;
          return (
            <div
              key={key}
              role="gridcell"
              aria-label={`${key}, ${list.length} card${list.length === 1 ? "" : "s"}`}
              className="pg-cal-day"
              data-outside={outside || undefined}
              data-weekend={weekend || undefined}
              data-today={key === today || undefined}
              data-over={over === key || undefined}
              onDragOver={(e) => { e.preventDefault(); setOver(key); }}
              onDragLeave={() => setOver((o) => (o === key ? null : o))}
              onDrop={(e) => { e.preventDefault(); setOver(null); drop(key, e.dataTransfer.getData("text/plain")); }}
            >
              <span className="pg-cal-day-head">
                <span className="pg-cal-date">{d.getUTCDate()}</span>
                <span className="pg-cal-wd">{DAYS[(d.getUTCDay() + 6) % 7]}</span>
                {list.length > 0 && <span className="pg-cal-n" title={`${list.length} card${list.length === 1 ? "" : "s"} due`}>{list.length}</span>}
              </span>
              {shown.map((c) => {
                const state = c.done ? "done" : dueState(c.due, c.done);
                return (
                  <Link
                    key={c.id}
                    href={`/b/${c.code}?card=${c.number}`}
                    draggable
                    onDragStart={(e) => { e.dataTransfer.setData("text/plain", c.id); e.dataTransfer.effectAllowed = "move"; }}
                    className="pg-cal-card"
                    data-state={state}
                    title={`${cardCode(c.code, c.number)} · ${c.boardName} · ${istParts(c.due).time}`}
                  >
                    <span className="pg-cal-top">
                      <i className="pg-cal-dot" data-state={state} aria-hidden="true" />
                      <span>{cardCode(c.code, c.number)}</span>
                      <time dateTime={c.due}>{c.done ? "Done" : istParts(c.due).time}</time>
                    </span>
                    <span className="pg-cal-name">{c.title}</span>
                  </Link>
                );
              })}
              {list.length > SHOW && (
                <button type="button" className="pg-cal-more" aria-expanded={all} onClick={() => setOpen((cur) => {
                  const n = new Set(cur);
                  if (n.has(key)) n.delete(key); else n.add(key);
                  return n;
                })}>
                  {all ? "Show less" : `+${list.length - SHOW} more`}
                </button>
              )}
            </div>
          );
        })}
      </div>
      </SlideSwap>
      {cards.length === 0 && <p className="pg-cal-none">No due dates this month. Set one on a card: hover it, press e, then Edit dates.</p>}
      {message}
    </section>
  );
}
