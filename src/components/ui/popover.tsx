"use client";

// Floating panel anchored to a button, like Trello's popovers. Rendered at the
// page root so the card window never clips it. It never scrolls the page or
// the card: it opens just below the button if it fits there, else just above
// it if it fits there, else on the side with more room and scrolls inside
// itself. It grows to the right from the button's left edge ("end": from its
// right edge, for buttons at the right side). Closes on Esc (before the card
// does) and on a click outside (the button and dropdown lists count as inside).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { OVERLAY_OPEN } from "@/components/ui/core/overlay-open";
import { IconClose } from "@/components/icons";

const GAP = 6;
const EDGE = 8;

export function Popover({ anchor, onClose, title, width = 304, align = "start", tall = false, beside, children, className = "" }: {
  anchor: HTMLElement | null;
  onClose: () => void;
  title?: string;
  width?: number;
  align?: "start" | "end";
  /** Tall panels (Attach): when they do not fit under the button, slide up over
   *  it and use the whole window height instead of scrolling in a small box. */
  tall?: boolean;
  /** Open next to the menu the button sits in (quick edit), not over it:
   *  "right" or "left" of that menu, top level with the button. */
  beside?: "right" | "left";
  children: React.ReactNode;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<React.CSSProperties | null>(null);
  const [up, setUp] = useState(false); // opened above the button (it then grows upward)
  const [side, setSide] = useState<"" | "right" | "left">(""); // opened beside a menu

  const nudged = useRef(false); // scrolled the page once to make room below
  const [closing, setClosing] = useState(false);
  // Fade out the same way it came in, then tell the parent (Esc, click
  // outside, ×). Closes decided by the parent are instant.
  const shut = useCallback(() => {
    if (closing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { onClose(); return; }
    setClosing(true);
    window.setTimeout(onClose, 120);
  }, [closing, onClose]);

  const place = useCallback(() => {
    if (!anchor || !anchor.isConnected) return;
    let r = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Dropdown fields: the list is at least as wide as the field.
    const w = Math.min(anchor.classList.contains("rt-select") ? Math.max(width, r.width) : width, vw - EDGE * 2);
    const left = Math.max(EDGE, Math.min(align === "end" ? r.right - w : r.left, vw - w - EDGE));
    // Full content height: the body scrolls inside the box, so add up the
    // parts (header + whole body) rather than reading the clipped box.
    const el = box.current;
    const natural = el
      ? Array.from(el.children).reduce((sum, c) => sum + (c as HTMLElement).scrollHeight, 0) + (el.offsetHeight - el.clientHeight)
      : 0;
    if (beside) {
      const menu = (anchor.closest(".qe-actions, [data-pop-menu]") ?? anchor).getBoundingClientRect();
      const fitsRight = menu.right + GAP + w <= vw - EDGE;
      const fitsLeft = menu.left - GAP - w >= EDGE;
      const goRight = beside === "right" ? fitsRight || !fitsLeft : !fitsLeft && fitsRight;
      if (fitsRight || fitsLeft) {
        const full = vh - EDGE * 2;
        const h = Math.min(natural || full, full);
        // Always level with the top of the menu, so every one of its popups
        // opens in the same place (owner 2026-12-25), moved up only to fit.
        const top = Math.max(EDGE, Math.min(menu.top, vh - EDGE - h));
        setPos({ left: goRight ? menu.right + GAP : menu.left - GAP - w, width: w, top, maxHeight: full });
        setUp(false);
        setSide(goRight ? "right" : "left");
        return;
      }
    }
    setSide("");
    // Little room under a button low on the page: scroll its page (or card)
    // up once, just enough, so the popup opens below it instead of over the
    // content above (owner 2026-12-25). Only when that page can scroll.
    if (!nudged.current && !tall && el && natural) {
      nudged.current = true;
      const want = Math.min(natural, 320) - (vh - EDGE - (r.bottom + GAP));
      if (want > 0) {
        let sp: HTMLElement | null = anchor.parentElement;
        while (sp && !(/(auto|scroll)/.test(getComputedStyle(sp).overflowY) && sp.scrollHeight > sp.clientHeight)) sp = sp.parentElement;
        const spare = sp ? sp.scrollHeight - sp.clientHeight - sp.scrollTop : 0;
        if (sp && spare > 0 && !sp.closest(".pop")) {
          sp.scrollTop += Math.min(want, spare);
          r = anchor.getBoundingClientRect();
        }
      }
    }
    const below = vh - EDGE - (r.bottom + GAP);   // room under the button
    const above = r.top - GAP - EDGE;             // room over the button
    if (tall && natural > below) {
      const full = vh - EDGE * 2;
      const h = Math.min(natural || full, full);
      setPos({ left, width: w, top: Math.max(EDGE, vh - EDGE - h), maxHeight: full });
      setUp(false);
      return;
    }
    // Below if it fits; also below (scrolling inside) when there is fair room
    // there, so long lists do not jump over the field; else above if it fits,
    // else the roomier side. Never taller than 70% of the window.
    const fair = Math.min(natural, 200);
    const up = natural > below && below < fair && (natural <= above || above > below);
    const cap = Math.max(320, Math.round(vh * 0.7));
    const room = Math.min(cap, Math.max(120, up ? above : below));
    const h = Math.min(natural || room, room);
    const top = up ? Math.max(EDGE, r.top - GAP - h) : r.bottom + GAP;
    setPos({ left, width: w, top, maxHeight: room });
    setUp(up);
  }, [anchor, width, align, tall, beside]);

  useLayoutEffect(() => { place(); }, [place]);
  // Measure again once the content has rendered (its height decides up or down).
  useEffect(() => { const id = requestAnimationFrame(place); return () => cancelAnimationFrame(id); }, [place, children]);

  useEffect(() => {
    const onMove = () => place();
    const onDown = (e: MouseEvent) => {
      const t = e.target as Element;
      if (box.current?.contains(t) || anchor?.contains(t) || t.closest?.(".rt-options, .pop, #ui-overlays")) return;
      shut();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // A dropdown list open inside this popover closes first.
      if (document.querySelector(`.rt-options, ${OVERLAY_OPEN}`)) return;
      e.stopPropagation();
      shut();
      anchor?.focus();
    };
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [anchor, shut, place]);

  if (!anchor || typeof document === "undefined") return null;
  return createPortal(
    <div ref={box} className={`pop${up ? " is-up" : ""}${side ? ` is-side-${side}` : ""}${pos ? " is-placed" : ""}${closing ? " is-closing" : ""} ${className}`} role="dialog" aria-label={title} style={pos ?? { visibility: "hidden", top: 0, left: 0 }}>
      {title && (
        <div className="pop-head">
          <span />
          <h4>{title}</h4>
          <button type="button" className="icon-btn" aria-label="Close" onClick={shut}><IconClose size={16} /></button>
        </div>
      )}
      <div className="pop-body">{children}</div>
    </div>,
    document.body,
  );
}
