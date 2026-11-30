"use client";

// Month calendar of due dates (phase 4.5D). Days follow India time.
// Drag a card onto another day to move its due date (same time of day);
// click it to open the card. People who cannot edit a card see the server
// refuse the change, and the card jumps back.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { setDue } from "@/app/(app)/b/card-actions";
import { IconBack, IconCalendar } from "@/components/icons";
import { dueState, istParts, istToIso } from "@/lib/due";

export type PlannerCard = { id: string; number: number; title: string; due: string; code: string; boardName: string; color: string; done: boolean };

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const cardCode = (code: string, n: number) => `${code}-${String(n).padStart(3, "0")}`;

export function Planner({ month, cards: initial }: { month: string; cards: PlannerCard[] }) {
  const router = useRouter();
  const [cards, setCards] = useState(initial);
  const [msg, setMsg] = useState("");
  const [over, setOver] = useState<string | null>(null);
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
      if (!r.ok) { setCards(before); setMsg(r.error); }
      else { setMsg(""); router.refresh(); }
    });
  }

  return (
    <section className="planner" aria-label="Planner">
      <header className="planner-head">
        <IconCalendar size={20} />
        <h1>{MONTH.format(first)}</h1>
        <div className="planner-nav">
          <Link href={`/planner?m=${prev}`} className="btn btn-light btn-sm" aria-label="Previous month"><IconBack size={16} /></Link>
          <Link href="/planner" className="btn btn-light btn-sm">Today</Link>
          <Link href={`/planner?m=${next}`} className="btn btn-light btn-sm planner-next" aria-label="Next month"><IconBack size={16} /></Link>
        </div>
        <p className="planner-sub">Cards with a due date on every board you can open. Drag a card to another day to move its due date.</p>
      </header>
      {msg && <p className="field-error planner-msg" role="alert">{msg}</p>}
      <div className="planner-grid" role="grid" aria-label={MONTH.format(first)}>
        {DAYS.map((d) => <div key={d} className="planner-dow" role="columnheader">{d}</div>)}
        {days.map((d) => {
          const key = ymd(d);
          const outside = d.getUTCMonth() !== m - 1;
          const list = byDay.get(key) ?? [];
          return (
            <div
              key={key}
              role="gridcell"
              aria-label={`${key}, ${list.length} card${list.length === 1 ? "" : "s"}`}
              className={`planner-day${outside ? " is-outside" : ""}${key === today ? " is-today" : ""}${over === key ? " is-over" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setOver(key); }}
              onDragLeave={() => setOver((o) => (o === key ? null : o))}
              onDrop={(e) => { e.preventDefault(); setOver(null); drop(key, e.dataTransfer.getData("text/plain")); }}
            >
              <span className="planner-date">{d.getUTCDate()}</span>
              {list.map((c) => (
                <Link
                  key={c.id}
                  href={`/b/${c.code}?card=${c.number}`}
                  draggable
                  onDragStart={(e) => { e.dataTransfer.setData("text/plain", c.id); e.dataTransfer.effectAllowed = "move"; }}
                  className={`planner-card is-${dueState(c.due, c.done)}`}
                  style={{ "--chip": c.color } as React.CSSProperties}
                  title={`${cardCode(c.code, c.number)} · ${c.boardName} · ${istParts(c.due).time}`}
                >
                  <span className="planner-card-code">{cardCode(c.code, c.number)}</span>
                  <span className="planner-card-title">{c.title}</span>
                </Link>
              ))}
            </div>
          );
        })}
      </div>
      {cards.length === 0 && <p className="planner-empty">No due dates this month. Set one on a card: hover it, press e, then Edit dates.</p>}
    </section>
  );
}
