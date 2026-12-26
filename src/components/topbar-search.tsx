"use client";

// The top bar search (owner, 2026-12-19), like Trello: matching cards drop
// down while you type (up to 10, archived ones marked); before you type, the
// boards you opened last are there (owner, 2026-12-26). Arrow keys move,
// Enter opens the picked card, and "Advanced search" opens the full search
// page with filters. Press "/" anywhere to jump here (SearchShortcut).
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useDismiss, useFloating, useInteractions, useTransitionStatus } from "@floating-ui/react";
import { quickSearch, recentBoards, type RecentBoard } from "@/app/(app)/search-actions";
import { IconCheck, IconSearch } from "@/components/icons";
import { OverlayPortal, POP_OUT, TOP_ONLY, keepPlaced, placementRules } from "@/components/ui/core/floating";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import type { SearchHit } from "@/lib/card-search";

export function TopbarSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ term: string; hits: SearchHit[] }>({ term: "", hits: [] });
  const [recent, setRecent] = useState<RecentBoard[] | null>(null);
  const [wanted, setWanted] = useState(false);
  const [active, setActive] = useState(-1);
  const [, start] = useTransition();
  const asked = useRef("");
  const term = q.trim();
  const hits = found.hits;
  const searching = term.length >= 2;
  const open = wanted;

  const { refs, floatingStyles, context, placement } = useFloating<HTMLElement>({
    open,
    onOpenChange: setWanted,
    placement: "bottom-start",
    strategy: "fixed",
    transform: false,
    middleware: placementRules("bottom"),
    whileElementsMounted: keepPlaced,
  });
  const { isMounted, status } = useTransitionStatus(context, { duration: { open: 0, close: POP_OUT } });
  const dismiss = useDismiss(context, { bubbles: TOP_ONLY, escapeKey: false });
  const { getFloatingProps } = useInteractions([dismiss]);

  // look up after a short pause in typing
  useEffect(() => {
    if (term.length < 2) return;
    const t = window.setTimeout(() => {
      asked.current = term;
      start(async () => {
        const r = await quickSearch(term);
        if (asked.current === term) { setFound({ term, hits: r }); setActive(-1); }
      });
    }, 180);
    return () => window.clearTimeout(t);
  }, [term]);

  function show() {
    if (!wanted) { setWanted(true); setActive(-1); }
    start(async () => setRecent(await recentBoards()));
  }
  const openBoard = (b: RecentBoard) => { setWanted(false); setQ(""); router.push(`/b/${b.code}`); };
  function type(next: string) {
    // a new search starts empty, not with the last one's cards
    if (term.length < 2 && next.trim().length >= 2) { setFound({ term: "", hits: [] }); setActive(-1); }
    if (term.length >= 2 && next.trim().length < 2) setActive(-1);
    setQ(next);
    setWanted(true);
  }
  const advanced = () => { setWanted(false); router.push(`/search${term ? `?q=${encodeURIComponent(term)}` : ""}`); };
  const go = (h: SearchHit) => { setWanted(false); setQ(""); router.push(`/b/${h.code}?card=${h.number}`); };
  const count = searching ? hits.length : recent?.length ?? 0;
  const rows = count + 1; // the cards or boards, then "Advanced search"

  return (
    <div className="sh-search" ref={refs.setReference} role="search">
      <IconSearch size={16} />
      <input
        type="search"
        name="rohtrello-card-search"
        data-card-search=""
        autoComplete="off"
        data-1p-ignore
        data-lpignore="true"
        value={q}
        placeholder="Search cards"
        aria-label="Search cards"
        maxLength={100}
        role="combobox"
        aria-expanded={open}
        aria-controls="ts-list"
        aria-activedescendant={open && active >= 0 ? `ts-opt-${active}` : undefined}
        onFocus={show}
        onClick={() => { if (!wanted) show(); }}
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setWanted(true); setActive((a) => (a + 1) % rows); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a <= 0 ? rows - 1 : a - 1)); }
          else if (e.key === "Enter") { e.preventDefault(); if (active < 0 || active >= count) advanced(); else if (searching) go(hits[active]); else if (recent) openBoard(recent[active]); }
          else if (e.key === "Escape") { setWanted(false); e.currentTarget.blur(); }
          else if (e.key === "Tab") setWanted(false);
        }}
      />
      <kbd className="ui-kbd" aria-hidden="true">/</kbd>
      {isMounted && (
        <OverlayPortal>
          <div ref={refs.setFloating} className="ui-pop-pos" style={floatingStyles} {...getFloatingProps()}>
            <div className="ui-pop ui-options sh-found" data-ui-box="" data-status={status} data-side={placement.split("-")[0]} data-align="start">
              <div className="ui-options-list" data-ui-scroll="" role="listbox" id="ts-list" aria-label={searching ? "Matching cards" : "Recent boards"}>
                <div className="ui-row-label" role="presentation">{searching ? "Cards" : "Recent boards"}</div>
                {!searching ? (
                  !recent ? <div className="sh-none"><SkeletonRows rows={3} avatar label="Loading your boards" /></div>
                  : recent.length === 0 ? <p className="sh-none">Boards you open show up here.</p>
                  : recent.map((b, i) => (
                    <button key={b.code} id={`ts-opt-${i}`} type="button" role="option" tabIndex={-1} aria-selected={active === i}
                      className="ui-row" data-active={active === i || undefined} onMouseEnter={() => setActive(i)} onClick={() => openBoard(b)}>
                      <span className="ui-row-media sh-thumb" style={{ background: b.thumb }} aria-hidden="true" />
                      <span className="ui-row-text"><span>{b.name}</span><small>{b.place}</small></span>
                    </button>
                  ))
                ) : hits.length === 0 ? (
                  found.term === term || !term
                    ? <p className="sh-none">No cards match.</p>
                    : <div className="sh-none"><SkeletonRows rows={2} label="Searching" /></div>
                ) : hits.map((h, i) => (
                  <button key={h.id} id={`ts-opt-${i}`} type="button" role="option" tabIndex={-1} aria-selected={active === i}
                    className="ui-row" data-active={active === i || undefined} onMouseEnter={() => setActive(i)} onClick={() => go(h)}>
                    <span className="ui-row-media sh-code" aria-hidden="true">{h.complete ? <IconCheck size={16} /> : h.code.slice(0, 2)}</span>
                    <span className="ui-row-text">
                      <span>{h.title}</span>
                      <small>{h.boardName}{h.listName ? `: ${h.listName}` : ""}{h.archived ? " · Archived" : ""}</small>
                    </span>
                  </button>
                ))}
                <div className="ui-row-line" role="presentation" />
                <button type="button" id={`ts-opt-${count}`} role="option" tabIndex={-1} aria-selected={active === count}
                  className="ui-row" data-active={active === count || undefined} onMouseEnter={() => setActive(count)} onClick={advanced}>
                  <span className="ui-row-media" aria-hidden="true"><IconSearch size={18} /></span>
                  <span className="ui-row-text"><span>Advanced search</span></span>
                  <kbd className="ui-kbd" aria-hidden="true">↵</kbd>
                </button>
              </div>
            </div>
          </div>
        </OverlayPortal>
      )}
    </div>
  );
}
