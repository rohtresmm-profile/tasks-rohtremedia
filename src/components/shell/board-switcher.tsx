"use client";

// "Switch boards" overlay (phase 4.5A), Trello-style layout, our own look:
// search, filter chips, Starred and Recent rows, every board, tile or list
// view, and a star on each board. Opens from the bottom dock, from the
// sidebar link, or with the "b" key anywhere outside a text field (the same
// key Trello uses, per trello.com/shortcuts). Enter opens the first match.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { loadSwitcher, toggleStar, type SwitcherBoard } from "@/app/(app)/b/nav-actions";
import { IconGridView, IconListView, IconSearch, IconStar } from "@/components/icons";
import { Dialog } from "@/components/ui/core/dialog";
import { IconButton } from "@/components/ui/core/icon-button";
import { OVERLAY_OPEN } from "@/components/ui/core/overlay-open";
import { Tabs } from "@/components/ui/core/tabs";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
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

  const show = useCallback(() => {
    setOpen(true);
    setQ("");
    start(async () => setBoards(await loadSwitcher()));
  }, []);
  const hide = useCallback(() => setOpen(false), []);

  useEffect(() => {
    try {
      if (localStorage.getItem(VIEW_KEY) === "list") setView("list");
    } catch {}
    const onOpen = () => show();
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
      if (e.key === "b" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector(`.modal-wrap, .share-wrap, .drawer, ${OVERLAY_OPEN}`)) {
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

  const section = (title: string, items: SwitcherBoard[], icon?: React.ReactNode) =>
    items.length === 0 ? null : (
      <section className="sh-sw-section" key={title}>
        <h3>{icon}{title}</h3>
        <ul data-view={view}>
          {items.map((b) => (
            <li key={b.id}>
              <button type="button" className="sh-sw-open" onClick={() => go(b)} aria-label={`Open ${b.name}`}>
                <span className="sh-sw-thumb" style={{ background: boardBgThumb(b.background, b.code) }} />
                <span className="sh-sw-name"><b>{b.name}</b><small>{b.code}{b.client ? ` · ${b.client}` : ""}</small></span>
              </button>
              <IconButton label={b.starred ? `Unstar ${b.name}` : `Star ${b.name}`} tooltip={false} selected={b.starred} aria-pressed={b.starred}
                className="sh-sw-star" icon={<IconStar size={16} filled={b.starred} />} onClick={() => star(b)} />
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <Dialog open={open} onClose={hide} title="Switch boards" size="lg" className="sh-sw"
      footer={<p className="sh-sw-hint"><kbd className="ui-kbd">B</kbd> opens this anywhere <span>·</span> <kbd className="ui-kbd">Enter</kbd> opens the first match <span>·</span> <kbd className="ui-kbd">Esc</kbd> closes</p>}>
      <div className="sh-sw-top">
        <label className="ui-input sh-sw-search">
          <IconSearch size={16} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && matches[0]) go(matches[0]); }}
            placeholder="Search your boards"
            aria-label="Search your boards"
          />
        </label>
        <Tabs label="Filter boards" value={filter} onChange={(v) => setFilter(v as Filter)} items={[{ value: "all", label: "All" }, { value: "starred", label: "Starred" }]} />
        <IconButton size="md" label={view === "grid" ? "Show as list" : "Show as tiles"} icon={view === "grid" ? <IconListView size={18} /> : <IconGridView size={18} />}
          onClick={() => {
            const v = view === "grid" ? "list" : "grid";
            setView(v);
            try { localStorage.setItem(VIEW_KEY, v); } catch {}
          }} />
      </div>
      {boards === null ? (
        <SkeletonRows rows={6} avatar label="Loading your boards" />
      ) : matches.length === 0 ? (
        <p className="sh-none">{q ? `No boards match “${q}”.` : filter === "starred" ? "No starred boards yet. Use the star on a board." : "You are not on any board yet."}</p>
      ) : q ? section("Results", matches) : (
        <>
          {section("Starred", starred, <IconStar size={16} />)}
          {filter === "all" && section("Recent", recent)}
          {filter === "all" && section("All boards", matches)}
        </>
      )}
    </Dialog>
  );
}
