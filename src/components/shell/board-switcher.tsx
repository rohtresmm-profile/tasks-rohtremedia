"use client";

// "Switch boards" overlay (phase 4.5A), Trello-style layout, our own look:
// search, filter chips, Starred and Recent rows, every board, tile or list
// view, and a star on each board. Opens from the bottom dock, from the
// sidebar link, or with the "b" key anywhere outside a text field (the same
// key Trello uses, per trello.com/shortcuts). Enter opens the first match.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { loadSwitcher, toggleStar, type SwitcherBoard } from "@/app/(app)/b/nav-actions";
import { IconClose, IconGridView, IconListView, IconSearch, IconStar } from "@/components/icons";
import { boardBgThumb } from "@/lib/board-bg";
import { OPEN_SWITCHER } from "./events";

type Filter = "all" | "starred";
const VIEW_KEY = "rt-switcher-view";

export function BoardSwitcher() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [boards, setBoards] = useState<SwitcherBoard[] | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [, start] = useTransition();
  const panel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const show = useCallback(() => {
    opener.current = document.activeElement as HTMLElement | null;
    setOpen(true);
    setQ("");
    start(async () => setBoards(await loadSwitcher()));
  }, []);
  const hide = useCallback(() => {
    setOpen(false);
    opener.current?.focus?.();
  }, []);

  useEffect(() => {
    try {
      if (localStorage.getItem(VIEW_KEY) === "list") setView("list");
    } catch {}
    const onOpen = () => show();
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
      if (e.key === "b" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector(".modal-wrap, .share-wrap, .drawer")) {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener(OPEN_SWITCHER, onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_SWITCHER, onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, [show]);

  useEffect(() => {
    if (open) setTimeout(() => search.current?.focus(), 0);
  }, [open]);

  const matches = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (boards ?? []).filter(
      (b) => (filter === "all" || b.starred) && (!term || `${b.name} ${b.code} ${b.client}`.toLowerCase().includes(term)),
    );
  }, [boards, q, filter]);
  const starred = matches.filter((b) => b.starred);
  const recent = [...matches].filter((b) => b.visitedAt).sort((a, b) => (b.visitedAt! > a.visitedAt! ? 1 : -1)).slice(0, 8);

  function go(b: SwitcherBoard) {
    setOpen(false);
    router.push(`/b/${b.code}`);
  }

  function star(b: SwitcherBoard) {
    const next = !b.starred;
    setBoards((all) => all?.map((x) => (x.id === b.id ? { ...x, starred: next } : x)) ?? null);
    start(async () => {
      const r = await toggleStar(b.id, next);
      if (!r.ok) setBoards((all) => all?.map((x) => (x.id === b.id ? { ...x, starred: !next } : x)) ?? null);
    });
  }

  // Esc closes; Tab stays inside the overlay.
  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); hide(); return; }
    if (e.key !== "Tab" || !panel.current) return;
    const items = panel.current.querySelectorAll<HTMLElement>("button, input, a[href]");
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  if (!open) return null;

  const Section = ({ title, icon, items }: { title: string; icon?: React.ReactNode; items: SwitcherBoard[] }) =>
    items.length === 0 ? null : (
      <section className="sw-section">
        <h3 className="sw-title">{icon}{title}</h3>
        <ul className={view === "grid" ? "sw-grid" : "sw-list"}>
          {items.map((b) => (
            <li key={`${title}-${b.id}`} className="sw-item">
              <button type="button" className="sw-open" onClick={() => go(b)} aria-label={`Open ${b.name}`}>
                <span className="sw-thumb" style={{ background: boardBgThumb(b.background, b.code) }} />
                <span className="sw-name"><b>{b.name}</b><small>{b.code}{b.client ? ` · ${b.client}` : ""}</small></span>
              </button>
              <button type="button" className={`sw-star${b.starred ? " is-on" : ""}`} aria-pressed={b.starred}
                aria-label={b.starred ? `Unstar ${b.name}` : `Star ${b.name}`} onClick={() => star(b)}>
                <IconStar size={15} filled={b.starred} />
              </button>
            </li>
          ))}
        </ul>
      </section>
    );

  return createPortal(
    <div className="sw-wrap" onKeyDown={onKeyDown}>
      <button type="button" className="sw-scrim" aria-label="Close" tabIndex={-1} onClick={hide} />
      <div className="sw" role="dialog" aria-modal="true" aria-label="Switch boards" ref={panel}>
        <div className="sw-top">
          <label className="sw-search">
            <IconSearch size={16} />
            <input
              ref={search}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && matches[0]) go(matches[0]); }}
              placeholder="Search your boards"
              aria-label="Search your boards"
            />
          </label>
          <button type="button" className="sw-tool" aria-label={view === "grid" ? "Show as list" : "Show as tiles"}
            title={view === "grid" ? "Show as list" : "Show as tiles"}
            onClick={() => {
              const v = view === "grid" ? "list" : "grid";
              setView(v);
              try { localStorage.setItem(VIEW_KEY, v); } catch {}
            }}>
            {view === "grid" ? <IconListView size={18} /> : <IconGridView size={18} />}
          </button>
          <button type="button" className="sw-tool" aria-label="Close" onClick={hide}><IconClose size={18} /></button>
        </div>
        <div className="sw-chips" role="tablist" aria-label="Filter boards">
          <button type="button" role="tab" aria-selected={filter === "all"} className={filter === "all" ? "is-on" : ""} onClick={() => setFilter("all")}>All</button>
          <button type="button" role="tab" aria-selected={filter === "starred"} className={filter === "starred" ? "is-on" : ""} onClick={() => setFilter("starred")}>Starred</button>
        </div>
        <div className="sw-body">
          {boards === null ? (
            <p className="sw-empty">Loading your boards…</p>
          ) : matches.length === 0 ? (
            <p className="sw-empty">{q ? `No boards match “${q}”.` : filter === "starred" ? "No starred boards yet. Use the star on a board." : "You are not on any board yet."}</p>
          ) : q ? (
            <Section title="Results" items={matches} />
          ) : (
            <>
              <Section title="Starred" icon={<IconStar size={15} />} items={starred} />
              {filter === "all" && <Section title="Recent" items={recent} />}
              {filter === "all" && <Section title="All boards" items={matches} />}
            </>
          )}
        </div>
        <p className="sw-hint"><kbd>b</kbd> opens this anywhere · <kbd>Enter</kbd> opens the first match · <kbd>Esc</kbd> closes</p>
      </div>
    </div>,
    document.body,
  );
}
