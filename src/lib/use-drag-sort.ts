"use client";

// Drag to reorder a short list (custom fields, dropdown options, checklist
// items) with the rows sliding out of the way while you drag, like the board.
// - While dragging, the order is a preview: the dragged row takes the place
//   of the row under the pointer once the pointer passes its middle.
// - On drop, onDrop(id, from, to) saves it; drop outside to cancel (the rows
//   slide back).
// - Every change of order animates: each row starts where it was on screen
//   and glides to its new place (FLIP, Web Animations). Respects reduced motion.
// Rows need {...itemProps(id)}, the list needs {...listProps} (it holds the ref).
import { useLayoutEffect, useRef, useState, type DragEvent } from "react";

export function useDragSort<E extends HTMLElement = HTMLUListElement>(ids: string[], onDrop: (id: string, from: number, to: number) => void) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [preview, setPreview] = useState<string[] | null>(null);
  const order = preview ?? ids;
  const ref = useFlip<E>(order.join("|"));
  const active = useRef<string | null>(null); // set at once on drag start; dragId (for styling) follows a frame later

  const reset = () => { active.current = null; setDragId(null); setPreview(null); };

  const overRow = (id: string, e: DragEvent<HTMLElement>) => {
    const d = active.current;
    if (!d) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (id === d) return;
    const from = order.indexOf(d);
    const to = order.indexOf(id);
    if (from < 0 || to < 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    const mid = r.top + r.height / 2;
    if (to > from ? e.clientY < mid : e.clientY > mid) return; // wait until the pointer passes the middle, so rows do not flicker
    const next = [...order];
    next.splice(from, 1);
    next.splice(to, 0, d);
    setPreview(next);
  };

  return {
    dragId,
    order,
    listProps: {
      ref,
      onDragOver: (e: DragEvent<E>) => { if (active.current) e.preventDefault(); },
      onDrop: (e: DragEvent<E>) => {
        const d = active.current;
        if (!d) return;
        e.preventDefault();
        const from = ids.indexOf(d);
        const to = order.indexOf(d);
        reset();
        if (from >= 0 && to >= 0 && from !== to) onDrop(d, from, to);
      },
    },
    itemProps: (id: string) => ({
      "data-sort-id": id,
      onDragStart: (e: DragEvent<HTMLElement>) => {
        e.stopPropagation();
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", id);
        active.current = id;
        // style the empty slot after the browser has taken the drag picture
        requestAnimationFrame(() => { if (active.current === id) setDragId(id); });
      },
      onDragOver: (e: DragEvent<HTMLElement>) => overRow(id, e),
      onDragEnd: reset,
    }),
  };
}

/** Rows (children with data-sort-id) glide from their old place to the new one whenever `key` (the order) changes. */
export function useFlip<E extends HTMLElement>(key: string) {
  const ref = useRef<E>(null);
  const last = useRef(new Map<string, number>());
  const lastKey = useRef(key);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const animate = key !== lastKey.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    lastKey.current = key;
    const next = new Map<string, number>();
    for (const el of box.querySelectorAll<HTMLElement>(":scope > [data-sort-id]")) {
      const id = el.dataset.sortId!;
      const top = el.offsetTop; // layout position, ignores transforms
      next.set(id, top);
      const old = last.current.get(id);
      if (!animate || old === undefined || old === top) continue;
      // where it is on screen right now, including a glide still in progress
      const t = getComputedStyle(el).transform;
      const now = t && t !== "none" ? new DOMMatrixReadOnly(t).m42 : 0;
      el.getAnimations().forEach((a) => { if (a.id === "flip") a.cancel(); });
      const dy = old + now - top;
      if (Math.abs(dy) < 1) continue;
      el.animate([{ transform: `translateY(${dy}px)` }, { transform: "translateY(0)" }],
        { id: "flip", duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    }
    last.current = next;
  });
  return ref;
}
