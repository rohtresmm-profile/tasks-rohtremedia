"use client";

// The live board: lists and cards with drag and drop, add-card and add-list
// composers, list menus, and live updates from other people.
//
// - Drag and drop: @hello-pangea/dnd (Apache-2.0), made for Trello-style
//   boards; works with mouse, touch and keyboard (space to lift, arrows to move).
// - Positions are fractional: a moved card gets the number halfway between its
//   new neighbours, so only that one card is written.
// - Moves show at once (optimistic) and are undone with a message if the
//   server refuses them. The database has the final say.
// - Live: Supabase Realtime sends list and card changes for this board
//   (row-level security applies); the page then refetches.
import {
  DragDropContext, Draggable, Droppable, type DraggableStateSnapshot, type DraggingStyle, type DropResult, type NotDraggingStyle,
} from "@hello-pangea/dnd";
import { useRouter } from "next/navigation";
import { CountUp } from "@/components/ui/count-up";
import { foldIn, foldOut, setCardOrigin } from "@/lib/card-motion";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import {
  addDefaultLists, archiveList, createCard, createList, moveCard, moveList, renameList, setListKind,
} from "@/app/(app)/b/actions";
import { IconArchive, IconClose, IconCollapse, IconPencil, IconTrash, IconPlus, IconAlert, IconCheck } from "@/components/icons";
import { setCardArchived } from "@/app/(app)/b/actions";
import { setCardComplete } from "@/app/(app)/b/phase46-actions";
import { ListActions } from "./list-actions";
import { dueShort, dueState } from "@/lib/due";
import { LABEL_COLORS, type BoardLabel, type LabelColor } from "@/lib/labels";
import { QuickEdit } from "./quick-edit";
import { useCardSway } from "./card-sway";
import { DeleteCardConfirm } from "./delete-card";
import { Popover } from "@/components/ui/popover";
import { cardCode } from "@/lib/card-code";
import { supabaseBrowser } from "@/lib/supabase/client";
import { CardFace } from "./board";
import { CardSkeleton } from "@/components/ui/skeletons";
import { daysLeft } from "@/lib/expiry";
import { ageLevel, type AgingSpeed } from "@/lib/powerups";
import { activeCount, cardMatches, useBoardFilter } from "@/lib/board-filter";

export type LBList = { id: string; name: string; kind: "normal" | "ready" | "done"; position: number; color: string | null; pinned: boolean };
export type LBCard = {
  id: string; number: number; title: string; titleA: string; listId: string; position: number; slots: boolean[]; hasRender: boolean;
  labelIds: string[]; memberIds: string[]; due: string | null; cover: "a" | "b" | "c" | null; // phase 4.5C
  complete: boolean; template: boolean; // phase 4.6
  counts: { attachments: number; checks: [number, number]; comments: number };
  fields: { text: string; color: LabelColor; title: string }[]; // phase 4.7B
  coverImg: string | null; // temporary cover (YouTube thumbnail) until uploads
  expiresAt: string | null; // the 15-day rule: when this card is deleted
  activeAt: string | null; // last change to the card (Filter: activity)
  yt?: { views: number | null; likes: number | null; comments: number | null } | null; // YouTube stats Power-Up
  repeat?: string | null; // Card repeater Power-Up: "Every Mon at 9 am"
};

type Props = {
  boardId: string;
  code: string;
  lists: LBList[];
  cards: LBCard[];
  canEdit: boolean;
  canManage: boolean;
  labels: BoardLabel[];
  openNumber?: number | null; // the card open in ?card=N (speed pass: hides the loading outline)
  people: { id: string; name: string }[];
  aging?: AgingSpeed | null; // Card aging Power-Up (null: off)
};

const STEP = 1024;
const MIN_GAP = 1e-6;

/** Position between two neighbours; `tight` means they are too close and the list should be re-spaced. */
function between(prev: number | undefined, next: number | undefined): { pos: number; tight: boolean } {
  if (prev === undefined && next === undefined) return { pos: STEP, tight: false };
  if (prev === undefined) return { pos: next! / 2, tight: next! < MIN_GAP * 2 };
  if (next === undefined) return { pos: prev + STEP, tight: false };
  return { pos: (prev + next) / 2, tight: next - prev < MIN_GAP * 2 };
}

/**
 * Drop animation: the library moves the card home with its own timing; we use
 * a shorter, softer settle so dropping feels smooth rather than snappy.
 */
function dropStyle(style: DraggingStyle | NotDraggingStyle | undefined, snap: DraggableStateSnapshot): React.CSSProperties | undefined {
  if (!style || !snap.isDropAnimating || !snap.dropAnimation) return style;
  const { moveTo } = snap.dropAnimation;
  return {
    ...style,
    transform: `translate(${moveTo.x}px, ${moveTo.y}px)`,
    transition: "transform 260ms cubic-bezier(0.2, 0.8, 0.2, 1)",
  };
}

// cardCode lives in src/lib/card-code.ts so server pages can use it too.

export function LiveBoard({ boardId, code, lists: serverLists, cards: serverCards, canEdit, canManage, labels, people, openNumber = null, aging = null }: Props) {
  const router = useRouter();
  // Speed pass: the card window's outline shows the instant a card is clicked;
  // the real card replaces it when its data arrives.
  const [opening, setOpening] = useState<number | null>(null);
  useEffect(() => { setOpening(null); }, [openNumber]);
  useEffect(() => {
    if (opening === null) return;
    const t = setTimeout(() => setOpening(null), 15000); // never stuck if the page fails to load
    return () => clearTimeout(t);
  }, [opening]);
  const onBoardClick = (e: React.MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element).closest?.("a[href*='?card=']") as HTMLAnchorElement | null;
    if (!a) return;
    const n = Number(new URL(a.href, window.location.href).searchParams.get("card"));
    if (Number.isInteger(n) && n > 0 && n !== openNumber) { setCardOrigin(n, a.getBoundingClientRect()); setOpening(n); }
  };
  const [lists, setLists] = useState(serverLists);
  const [cards, setCards] = useState(serverCards);
  const [error, setError] = useState("");
  const [quick, setQuick] = useState<{ card: LBCard; rect: DOMRect } | null>(null);
  // the trash button on a card (managers): "Delete for good?" right next to it
  const [toDelete, setToDelete] = useState<{ card: LBCard; anchor: HTMLElement } | null>(null);
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);

  // Round tick on the card front: mark complete (or not) right on the board.
  function toggleComplete(card: LBCard) {
    const next = !card.complete;
    setCards((all) => all.map((c) => (c.id === card.id ? { ...c, complete: next } : c)));
    startTransition(async () => {
      const r = await setCardComplete(card.id, next);
      if (!r.ok) {
        setCards((all) => all.map((c) => (c.id === card.id ? { ...c, complete: !next } : c)));
        setError(r.error);
      }
    });
  }

  // Archive a card (hover button or "c"), with Undo, like Trello. An archived
  // card keeps its place in the 15-day clean-up.
  // 13 Animated undo: the card folds out of its list; Undo puts it back in the
  // same spot at once (unfolding) while the server catches up.
  function archiveCard(card: LBCard) {
    const before = cards;
    const el = document.querySelector<HTMLElement>(`.card-wrap[data-card-id="${card.id}"]`);
    foldOut(el, () => setCards((all) => all.filter((c) => c.id !== card.id)));
    startTransition(async () => {
      const r = await setCardArchived(card.id, true);
      if (!r.ok) { setCards(before); setError(r.error); return; }
      setNotice({
        text: `${cardCode(code, card.number)} archived.`,
        undo: () => {
          setNotice(null);
          setCards((all) => (all.some((c) => c.id === card.id) ? all : [...all, card].sort((x, y) => x.position - y.position)));
          setReturning(card.id);
          startTransition(async () => {
            const u = await setCardArchived(card.id, false);
            if (!u.ok) { setCards((all) => all.filter((c) => c.id !== card.id)); setError(u.error); }
          });
        },
      });
    });
  }
  const [returning, setReturning] = useState<string | null>(null);
  useLayoutEffect(() => {
    if (!returning) return;
    foldIn(document.querySelector<HTMLElement>(`.card-wrap[data-card-id="${returning}"]`));
    setReturning(null);
  }, [returning]);

  // 10 Animated sorting on the board: when cards change place without a drag
  // (list sorted, filter, a rule or someone else moved them), each card glides
  // from where it was. Drags animate on their own, so they are left alone.
  const flipAt = useRef(new Map<string, { x: number; y: number }>());
  const dragQuietUntil = useRef(0);
  useLayoutEffect(() => {
    const canvas = document.querySelector<HTMLElement>(".board-page .board-canvas");
    if (!canvas) return;
    const cv = canvas.getBoundingClientRect();
    const animate = Date.now() > dragQuietUntil.current && !document.documentElement.classList.contains("rt-card-drag")
      && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new Map<string, { x: number; y: number }>();
    for (const el of canvas.querySelectorAll<HTMLElement>(".card-wrap[data-card-id]")) {
      const lc = el.parentElement;
      const r = el.getBoundingClientRect();
      const pos = { x: r.left - cv.left + canvas.scrollLeft, y: r.top - cv.top + (lc?.scrollTop ?? 0) };
      const id = el.dataset.cardId!;
      next.set(id, pos);
      const old = flipAt.current.get(id);
      if (!animate || !old || el.classList.contains("is-dragging")) continue;
      const dx = old.x - pos.x;
      const dy = old.y - pos.y;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      el.getAnimations().forEach((a) => { if (a.id === "board-flip") a.cancel(); });
      el.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], { id: "board-flip", duration: 320, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    }
    flipAt.current = next;
  });
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 7000);
    return () => clearTimeout(t);
  }, [notice]);
  const hovered = useRef<{ card: LBCard; el: HTMLElement } | null>(null);
  const collapseKey = `rt-collapsed-${boardId}`;
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  // Collapsed lists are remembered per board in this browser (board menu: "Collapse all lists").
  useEffect(() => {
    try {
      const raw = localStorage.getItem(collapseKey);
      if (raw) setCollapsed(new Set(JSON.parse(raw) as string[]));
    } catch {}
  }, [collapseKey]);
  const saveCollapsed = (next: Set<string>) => {
    setCollapsed(next);
    try { localStorage.setItem(collapseKey, JSON.stringify([...next])); } catch {}
  };
  const toggleCollapsed = (id: string) => {
    const next = new Set(collapsed);
    if (next.has(id)) next.delete(id); else next.add(id);
    saveCollapsed(next);
  };
  useEffect(() => {
    const onAll = (e: Event) => {
      const d = (e as CustomEvent<{ boardId: string; collapse: boolean }>).detail;
      if (d?.boardId !== boardId) return;
      saveCollapsed(d.collapse ? new Set(lists.map((l) => l.id)) : new Set());
    };
    window.addEventListener("rt:collapse-all", onAll);
    return () => window.removeEventListener("rt:collapse-all", onAll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardId, lists, collapseKey]);

  // "e" on a hovered card opens quick edit, like Trello.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "c" && canEdit && hovered.current && !document.querySelector(".modal-wrap, .qe-wrap, .share-wrap, .drawer, .sw-wrap, .la")
          && !(t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)))) {
        e.preventDefault();
        const card = hovered.current.card;
        hovered.current = null;
        archiveRef.current(card);
        return;
      }
      if (e.key !== "e") return;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (!hovered.current || document.querySelector(".modal-wrap, .qe-wrap, .share-wrap, .drawer, .sw-wrap, .la")) return;
      e.preventDefault();
      setQuick({ card: hovered.current.card, rect: hovered.current.el.getBoundingClientRect() });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canEdit]);

  const archiveRef = useRef(archiveCard);
  archiveRef.current = archiveCard;
  const labelById = new Map(labels.map((l) => [l.id, l]));
  const personById = new Map(people.map((p) => [p.id, p.name]));
  const [, startTransition] = useTransition();

  // New data from the server (after a refresh) replaces the local copy.
  useEffect(() => setLists(serverLists), [serverLists]);
  useEffect(() => setCards(serverCards), [serverCards]);

  // Live updates: refetch shortly after any list or card change on this board.
  useEffect(() => {
    const supabase = supabaseBrowser();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 250);
    };
    const channel = supabase
      .channel(`board-${boardId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "cards", filter: `board_id=eq.${boardId}` }, soon)
      .on("postgres_changes", { event: "*", schema: "public", table: "lists", filter: `board_id=eq.${boardId}` }, soon)
      .on("postgres_changes", { event: "*", schema: "public", table: "board_labels", filter: `board_id=eq.${boardId}` }, soon)
      // These two have no board column; row-level security limits events to boards this person can open.
      .on("postgres_changes", { event: "*", schema: "public", table: "card_labels" }, soon)
      .on("postgres_changes", { event: "*", schema: "public", table: "card_members" }, soon)
      .on("postgres_changes", { event: "*", schema: "public", table: "card_links" }, soon)
      .on("postgres_changes", { event: "*", schema: "public", table: "checklists" }, soon)
      .on("postgres_changes", { event: "*", schema: "public", table: "checklist_items" }, soon)
      // phase 4.7: custom fields and comments
      .on("postgres_changes", { event: "*", schema: "public", table: "custom_fields", filter: `board_id=eq.${boardId}` }, soon)
      .on("postgres_changes", { event: "*", schema: "public", table: "custom_field_options" }, soon)
      .on("postgres_changes", { event: "*", schema: "public", table: "card_field_values" }, soon)
      .on("postgres_changes", { event: "*", schema: "public", table: "comments" }, soon)
      .subscribe();
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [boardId, router]);

  // Messages disappear on their own.
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(""), 6000);
    return () => clearTimeout(t);
  }, [error]);

  function run(action: () => Promise<{ ok: boolean; error?: string }>, undo?: () => void) {
    startTransition(async () => {
      const res = await action();
      if (!res.ok) {
        undo?.();
        setError(res.error ?? "Something went wrong.");
        router.refresh();
      }
    });
  }

  const sortedLists = [...lists].sort((a, b) => a.position - b.position);
  const cardsIn = (listId: string) => cards.filter((c) => c.listId === listId).sort((a, b) => a.position - b.position);
  // Filter (F): cards that do not match are hidden; dragging waits until the filter is cleared.
  const { filter } = useBoardFilter(boardId);
  const filtering = activeCount(filter) > 0;
  const labelName = (id: string) => labels.find((l) => l.id === id)?.name ?? "";
  const personName = (id: string) => people.find((p) => p.id === id)?.name ?? "";
  const shownIn = (listId: string) => (filtering
    ? cardsIn(listId).filter((c) => cardMatches({
        title: c.title, code: cardCode(code, c.number), labelIds: c.labelIds, memberIds: c.memberIds, due: c.due, complete: c.complete,
        activeAt: c.activeAt, fieldText: c.fields.map((f) => f.title),
      }, filter, { labelName, personName }))
    : cardsIn(listId));
  const matchCount = filtering ? sortedListsIds().reduce((n, id) => n + shownIn(id).length, 0) : 0;
  function sortedListsIds() { return lists.map((l) => l.id); }
  const kindOf = (listId: string) => lists.find((l) => l.id === listId)?.kind;

  // card flight: swing while dragging, a short settle where it lands
  const sway = useCardSway();
  const [landed, setLanded] = useState<string | null>(null);
  useEffect(() => {
    if (!landed) return;
    const t = setTimeout(() => setLanded(null), 520);
    return () => clearTimeout(t);
  }, [landed]);

  function onDragEnd(r: DropResult) {
    const { destination: dest, source: src, draggableId, type } = r;
    sway.stop();
    if (dest) setLanded(draggableId);
    if (!dest || (dest.droppableId === src.droppableId && dest.index === src.index)) return;

    if (type === "LIST") {
      const others = sortedLists.filter((l) => l.id !== draggableId);
      const { pos, tight } = between(others[dest.index - 1]?.position, others[dest.index]?.position);
      const before = lists;
      setLists(lists.map((l) => (l.id === draggableId ? { ...l, position: pos } : l)));
      run(() => moveList(draggableId, pos, tight), () => setLists(before));
      return;
    }

    const from = src.droppableId;
    const to = dest.droppableId;
    if (from !== to && !canManage && (kindOf(to) === "done" || kindOf(from) === "done")) {
      setError("Only a manager can move cards into or out of the Done list.");
      return;
    }
    const others = cardsIn(to).filter((c) => c.id !== draggableId);
    const { pos, tight } = between(others[dest.index - 1]?.position, others[dest.index]?.position);
    const before = cards;
    setCards(cards.map((c) => (c.id === draggableId ? { ...c, listId: to, position: pos } : c)));
    run(() => moveCard(draggableId, to, pos, tight), () => setCards(before));
  }

  if (sortedLists.length === 0) {
    return (
      <div className="board-canvas">
        <div className="board-empty">
          <h2>This board has no lists yet</h2>
          {canManage ? (
            <>
              <p>Start with the usual video pipeline: Ideas, Scripting, Voice-over, Editing, Review, Ready to publish, Published.</p>
              <button type="button" className="btn btn-primary" onClick={() => run(() => addDefaultLists(boardId))}>
                <IconPlus size={16} /> Add the usual lists
              </button>
            </>
          ) : (
            <p>A manager has to add the lists first.</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="board-live" onClick={onBoardClick}>
      {opening !== null && <CardSkeleton onClose={() => setOpening(null)} />}
      {error && (
        <div className="board-toast board-toast-bad" role="alert">
          <span className="bt-ico" aria-hidden="true"><IconAlert size={16} /></span>
          <span className="bt-text">{error}</span>
          <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => setError("")}><IconClose size={14} /></button>
        </div>
      )}
      {filtering && (
        <div className="bf-banner" role="status">
          <b>{matchCount}</b> card{matchCount === 1 ? "" : "s"} match the filter. Cards cannot be dragged while it is on.
        </div>
      )}
      <DragDropContext
        // Card drags auto-scroll the board sideways (owner, 2026-12-19). The drag
        // library supports only one scroll box per list, so for the length of a
        // card drag the lists' own scrolling is clipped (position kept) and the
        // board is the scroll box it moves and keeps measured. See theme-standard.css.
        onBeforeCapture={(b) => { if (cards.some((c) => c.id === b.draggableId)) document.documentElement.classList.add("rt-card-drag"); }}
        onDragStart={() => { dragQuietUntil.current = Date.now() + 60_000; sway.start(); }}
        onDragEnd={(r) => { dragQuietUntil.current = Date.now() + 900; document.documentElement.classList.remove("rt-card-drag"); onDragEnd(r); }}>
        <Droppable droppableId="board" direction="horizontal" type="LIST">
          {(boardDrop) => (
            <div className="board-canvas" data-board-id={boardId} ref={boardDrop.innerRef} {...boardDrop.droppableProps}>
              {sortedLists.map((list, li) => (
                <Draggable key={list.id} draggableId={list.id} index={li} isDragDisabled={!canManage}>
                  {(listDrag, listSnap) => (
                    collapsed.has(list.id) ? (
                    <section
                      ref={listDrag.innerRef}
                      {...listDrag.draggableProps}
                      {...(listDrag.dragHandleProps ?? {})}
                      style={dropStyle(listDrag.draggableProps.style, listSnap)}
                      className={`list list-collapsed list-${list.kind}${listSnap.isDragging && !listSnap.isDropAnimating ? " is-dragging" : ""}${landed === list.id ? " is-landed" : ""}`}
                      aria-label={`${list.name} (collapsed)`}
                    >
                      <button type="button" className="list-expand" onClick={() => toggleCollapsed(list.id)} aria-label={`Expand ${list.name}`} title="Expand list">
                        <IconCollapse size={16} />
                        <span className="list-vname">{list.name}</span>
                        {cardsIn(list.id).length > 0 && <span className="list-count"><CountUp value={cardsIn(list.id).length} duration={400} /></span>}
                      </button>
                    </section>
                    ) : (
                    <section
                      ref={listDrag.innerRef}
                      {...listDrag.draggableProps}
                      style={{ ...dropStyle(listDrag.draggableProps.style, listSnap), ...(list.color ? { "--list-hex": LABEL_COLORS.find((c) => c.id === list.color)?.hex } : {}) } as React.CSSProperties}
                      className={`list list-${list.kind}${list.color ? ` list-c-${list.color} is-tinted` : ""}${list.pinned ? " is-pinned" : ""}${listSnap.isDragging && !listSnap.isDropAnimating ? " is-dragging" : ""}${landed === list.id ? " is-landed" : ""}`}
                      aria-label={list.name}
                      data-list-id={list.id}
                    >
                      <ListHead
                        boardId={boardId}
                        index={li}
                        canEdit={canEdit}
                        run={(fn, okText) => startTransition(async () => {
                          const r = await fn();
                          if (!r.ok) { setError(r.error ?? "Something went wrong."); router.refresh(); }
                          else if (okText) setNotice({ text: okText });
                        })}
                        onAddCard={() => window.dispatchEvent(new CustomEvent("rt:add-card", { detail: list.id }))}
                        onCollapse={() => toggleCollapsed(list.id)}
                        list={list}
                        count={shownIn(list.id).length}
                        canManage={canManage}
                        dragHandle={listDrag.dragHandleProps}
                        onRename={(name) => {
                          const before = lists;
                          setLists(lists.map((l) => (l.id === list.id ? { ...l, name } : l)));
                          run(() => renameList(list.id, name), () => setLists(before));
                        }}
                        onKind={(kind) => run(() => setListKind(list.id, kind))}
                        onArchive={() => run(() => archiveList(list.id))}
                      />
                      <Droppable droppableId={list.id} type="CARD">
                        {(cardDrop, cardSnap) => (
                          <div
                            ref={cardDrop.innerRef}
                            {...cardDrop.droppableProps}
                            className={`list-cards${cardSnap.isDraggingOver ? " is-over" : ""}`}
                          >
                            {shownIn(list.id).map((card, ci) => (
                              <Draggable key={card.id} draggableId={card.id} index={ci} isDragDisabled={!canEdit || filtering}>
                                {(cardDrag, snap) => (
                                  <div
                                    ref={cardDrag.innerRef}
                                    {...cardDrag.draggableProps}
                                    {...cardDrag.dragHandleProps}
                                    style={dropStyle(cardDrag.draggableProps.style, snap)}
                                    className={`card-wrap${snap.isDragging && !snap.isDropAnimating ? " is-dragging" : ""}${landed === card.id ? " is-landed" : ""}${aging && !card.complete && list.kind !== "done" ? ` age-${ageLevel(card.activeAt, aging)}` : ""}`}
                                    data-card-id={card.id}
                                    onMouseEnter={(e) => { hovered.current = { card, el: e.currentTarget }; }}
                                    onMouseLeave={() => { if (hovered.current?.card.id === card.id) hovered.current = null; }}
                                  >
                                    <CardFace
                                      card={{
                                        code: cardCode(code, card.number),
                                        title: card.title,
                                        slots: card.slots,
                                        hasRender: card.hasRender,
                                        labels: card.labelIds.map((id) => labelById.get(id)).filter((l): l is BoardLabel => Boolean(l)).map((l) => ({ text: l.name, color: l.color })),
                                        people: card.memberIds.map((id) => personById.get(id)).filter((n): n is string => Boolean(n)),
                                        due: card.due ? { text: dueShort(card.due), state: card.complete ? "done" : dueState(card.due, list.kind === "done") } : undefined,
                                        complete: card.complete,
                                        template: card.template,
                                        counts: card.counts,
                                        fields: card.fields,
                                        coverImg: card.coverImg ?? undefined,
                                        daysLeft: card.expiresAt ? Math.max(0, daysLeft(card.expiresAt)) : undefined,
                                        yt: card.yt ?? undefined,
                                        repeat: card.repeat ?? undefined,
                                      }}
                                      href={`/b/${code}?card=${card.number}`}
                                      onToggleComplete={canEdit ? () => toggleComplete(card) : undefined}
                                    />
                                    <button
                                      type="button"
                                      className="card-quick"
                                      aria-label={`Quick edit ${cardCode(code, card.number)}`}
                                      title="Quick edit (e)"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        const el = (e.currentTarget.parentElement as HTMLElement) ?? e.currentTarget;
                                        setQuick({ card, rect: el.getBoundingClientRect() });
                                      }}
                                    >
                                      <IconPencil size={15} />
                                    </button>
                                    {canManage ? (
                                      <button
                                        type="button"
                                        className="card-quick card-archive card-delete"
                                        aria-label={`Delete ${cardCode(code, card.number)} for good`}
                                        title="Delete card for good"
                                        data-no-loader
                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setToDelete({ card, anchor: e.currentTarget }); }}
                                      >
                                        <IconTrash size={15} />
                                      </button>
                                    ) : canEdit && (
                                      <button
                                        type="button"
                                        className="card-quick card-archive"
                                        aria-label={`Archive ${cardCode(code, card.number)}`}
                                        title="Archive card (c)"
                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); archiveCard(card); }}
                                      >
                                        <IconArchive size={14} />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </Draggable>
                            ))}
                            {cardDrop.placeholder}
                          </div>
                        )}
                      </Droppable>
                      {canEdit && list.kind === "normal" ? (
                        <AddCard listId={list.id} onAdd={(title) => new Promise((done) => startTransition(async () => {
                          const res = await createCard(list.id, title);
                          if (!res.ok) setError(res.error);
                          done(res.ok);
                        }))} />
                      ) : (
                        <p className="list-foot">
                          {list.kind === "ready" ? "Only complete cards can enter" : list.kind === "done" ? "Managers move finished cards here" : "View only"}
                        </p>
                      )}
                    </section>
                    )
                  )}
                </Draggable>
              ))}
              {boardDrop.placeholder}
              {canManage && <AddList onAdd={(name) => run(() => createList(boardId, name))} />}
            </div>
          )}
        </Droppable>
      </DragDropContext>
      {toDelete && (
        <Popover anchor={toDelete.anchor} onClose={() => setToDelete(null)} width={360} align="end" className="cdel-pop">
          <DeleteCardConfirm cardId={toDelete.card.id} code={cardCode(code, toDelete.card.number)}
            onCancel={() => setToDelete(null)}
            onError={(t) => { setToDelete(null); setError(t); }}
            onDeleted={() => {
              const gone = toDelete.card.id;
              setToDelete(null);
              setCards((cur) => cur.filter((c) => c.id !== gone));
            }} />
        </Popover>
      )}
      {notice && (
        <div className="board-toast board-toast-ok" role="status">
          <span className="bt-ico" aria-hidden="true"><IconCheck size={16} /></span>
          <span className="bt-text">{notice.text}</span>
          {notice.undo && <button type="button" className="btn btn-light btn-sm" onClick={notice.undo}>Undo</button>}
          <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => setNotice(null)}><IconClose size={14} /></button>
        </div>
      )}
      {quick && (
        <QuickEdit
          card={{
            id: quick.card.id,
            number: quick.card.number,
            code: cardCode(code, quick.card.number),
            title: quick.card.titleA,
            labelIds: quick.card.labelIds,
            memberIds: quick.card.memberIds,
            due: quick.card.due,
            cover: quick.card.cover,
          }}
          rect={quick.rect}
          boardId={boardId}
          boardCode={code}
          labels={labels}
          people={people}
          canEdit={canEdit}
          canManage={canManage}
          onClose={() => setQuick(null)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- list header
function ListHead({
  list, count, canManage, dragHandle, onRename, onKind, onArchive, onCollapse, boardId, index, canEdit, run, onAddCard,
}: {
  boardId: string;
  index: number;
  canEdit: boolean;
  run: (fn: () => Promise<{ ok: boolean; error?: string }>, okText?: string) => void;
  onAddCard: () => void;
  onCollapse: () => void;
  list: LBList;
  count: number;
  canManage: boolean;
  dragHandle: object | null | undefined;
  onRename: (name: string) => void;
  onKind: (kind: LBList["kind"]) => void;
  onArchive: () => void;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <header className="list-head" {...(dragHandle ?? {})}>
      {editing ? (
        <input
          className="list-name-input"
          defaultValue={list.name}
          maxLength={60}
          autoFocus
          aria-label="List name"
          onBlur={(e) => {
            const v = e.currentTarget.value.trim();
            setEditing(false);
            if (v && v !== list.name) onRename(v);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setEditing(false);
          }}
        />
      ) : (
        <h3
          onClick={() => canManage && setEditing(true)}
          title={canManage ? "Click to rename" : undefined}
          className={canManage ? "is-editable" : undefined}
        >
          {list.name}
        </h3>
      )}
      {count > 0 && <span className="list-count" aria-label={`${count} card${count === 1 ? "" : "s"}`}>{count}</span>}
      <button type="button" className="icon-btn list-collapse" onClick={onCollapse} aria-label={`Collapse ${list.name}`} title="Collapse list">
        <IconCollapse size={15} />
      </button>
      {list.kind === "done" && <span className="list-flag" title="Finished cards. Only managers move cards in or out.">Done</span>}
      {list.kind === "ready" && <span className="list-flag list-flag-ok" title="Only complete cards may enter: chosen title and thumbnail, description, Frame.io link and copyright screenshot">Ready</span>}
      {list.pinned && <span className="list-pin" title="Pinned: stays at the left">Pinned</span>}
      <span className="list-menu">
        <ListActions
          list={list}
          boardId={boardId}
          index={index}
          canManage={canManage}
          canEdit={canEdit}
          onAddCard={onAddCard}
          onRename={() => setEditing(true)}
          onKind={onKind}
          onArchive={onArchive}
          run={run}
        />
      </span>
    </header>
  );
}

// ---------------------------------------------------------------- composers
function AddCard({ listId, onAdd }: { listId: string; onAdd: (title: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [back, setBack] = useState(false);
  const close = () => { setOpen(false); setBack(true); };
  // "Add card" in the list actions menu opens this composer.
  useEffect(() => {
    const onOpen = (e: Event) => { if ((e as CustomEvent<string>).detail === listId) setOpen(true); };
    window.addEventListener("rt:add-card", onOpen);
    return () => window.removeEventListener("rt:add-card", onOpen);
  }, [listId]);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  async function submit() {
    const v = box.current?.value.trim() ?? "";
    if (!v || busy) return;
    setBusy(true);
    const ok = await onAdd(v);
    setBusy(false);
    if (ok && box.current) {
      box.current.value = "";
      box.current.focus();
    }
  }

  if (!open) {
    return <button type="button" className={`add-card${back ? " is-back" : ""}`} onClick={() => setOpen(true)}><IconPlus size={16} /> Add a card</button>;
  }
  return (
    <div className="composer">
      <textarea
        ref={box}
        autoFocus
        rows={2}
        maxLength={100}
        placeholder="Video title (title A)"
        aria-label="New card title"
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void submit(); }
          if (e.key === "Escape") close();
        }}
      />
      <div className="composer-row">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => void submit()} disabled={busy}>Add card</button>
        <button type="button" className="icon-btn" aria-label="Cancel" onClick={close}><IconClose size={16} /></button>
      </div>
    </div>
  );
}

function AddList({ onAdd }: { onAdd: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  // after closing, the button fades back in instead of popping (owner 2026-12-25)
  const [back, setBack] = useState(false);
  const close = () => { setOpen(false); setBack(true); };
  const input = useRef<HTMLInputElement>(null);
  const submit = () => {
    const v = input.current?.value.trim() ?? "";
    if (!v) return;
    onAdd(v);
    if (input.current) input.current.value = "";
  };
  if (!open) {
    return <button type="button" className={`add-list${back ? " is-back" : ""}`} onClick={() => setOpen(true)}><IconPlus size={16} /> Add another list</button>;
  }
  return (
    <div className="list list-composer">
      <input
        className="lc-input"
        ref={input}
        autoFocus
        maxLength={60}
        placeholder="List name"
        aria-label="New list name"
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
          if (e.key === "Escape") close();
        }}
      />
      <div className="composer-row lc-row">
        <button type="button" className="btn btn-primary btn-sm" onClick={submit}>Add list</button>
        <button type="button" className="icon-btn lc-cancel" aria-label="Cancel" title="Cancel" onClick={close}><IconClose size={16} /></button>
      </div>
    </div>
  );
}

