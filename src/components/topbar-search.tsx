"use client";

// The top bar search (owner, 2026-12-19), like Trello: matching cards drop
// down while you type (up to 10, archived ones marked), arrow keys move,
// Enter opens the picked card, and "Advanced search" opens the full search
// page with filters. Press "/" anywhere to jump here (SearchShortcut).
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { quickSearch } from "@/app/(app)/search-actions";
import { IconCheck, IconSearch } from "@/components/icons";
import type { SearchHit } from "@/lib/card-search";

export function TopbarSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const asked = useRef("");

  // look up after a short pause in typing
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setHits([]); return; }
    const t = window.setTimeout(() => {
      asked.current = term;
      start(async () => {
        const r = await quickSearch(term);
        if (asked.current === term) { setHits(r); setActive(-1); }
      });
    }, 180);
    return () => window.clearTimeout(t);
  }, [q]);

  // click outside closes
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", down);
    return () => document.removeEventListener("mousedown", down);
  }, [open]);

  const advanced = () => { setOpen(false); router.push(`/search${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`); };
  const go = (h: SearchHit) => { setOpen(false); setQ(""); router.push(`/b/${h.code}?card=${h.number}`); };
  const rows = hits.length + 1; // the cards, then "Advanced search"

  return (
    <div className="topbar-search ts" ref={box} role="search">
      <IconSearch size={16} />
      <input
        type="search"
        name="rohtrello-card-search"
        autoComplete="off"
        data-1p-ignore
        data-lpignore="true"
        value={q}
        placeholder="Search cards"
        aria-label="Search cards"
        maxLength={100}
        role="combobox"
        aria-expanded={open && q.trim().length >= 2}
        aria-controls="ts-list"
        aria-activedescendant={active >= 0 ? `ts-opt-${active}` : undefined}
        onFocus={() => setOpen(true)}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => (a + 1) % rows); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a <= 0 ? rows - 1 : a - 1)); }
          else if (e.key === "Enter") { e.preventDefault(); if (active >= 0 && active < hits.length) go(hits[active]); else advanced(); }
          else if (e.key === "Escape") { setOpen(false); (e.target as HTMLInputElement).blur(); }
        }}
      />
      <kbd>/</kbd>
      {open && q.trim().length >= 2 && (
        <div className="ts-pop" role="listbox" id="ts-list" aria-label="Matching cards">
          <p className="ts-label">Cards</p>
          {hits.length === 0 ? (
            <p className="ts-empty">{loading ? "Searching…" : "No cards match."}</p>
          ) : hits.map((h, i) => (
            <button key={h.id} id={`ts-opt-${i}`} type="button" role="option" aria-selected={active === i}
              className={`ts-row${active === i ? " is-active" : ""}`} onMouseEnter={() => setActive(i)} onClick={() => go(h)}>
              <span className="ts-ico" aria-hidden="true">{h.complete ? <IconCheck size={14} /> : h.code.slice(0, 2)}</span>
              <span className="ts-text">
                <b>{h.title}</b>
                <small>{h.boardName}{h.listName ? `: ${h.listName}` : ""}{h.archived ? " · Archived" : ""}</small>
              </span>
            </button>
          ))}
          <button type="button" id={`ts-opt-${hits.length}`} role="option" aria-selected={active === hits.length}
            className={`ts-row ts-adv${active === hits.length ? " is-active" : ""}`} onMouseEnter={() => setActive(hits.length)} onClick={advanced}>
            <span className="ts-ico" aria-hidden="true"><IconSearch size={14} /></span>
            <span className="ts-text"><b>Advanced search</b></span>
            <kbd aria-hidden="true">↵</kbd>
          </button>
        </div>
      )}
    </div>
  );
}
