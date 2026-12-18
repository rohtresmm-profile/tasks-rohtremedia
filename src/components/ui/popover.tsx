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
import { IconClose } from "@/components/icons";

const GAP = 6;
const EDGE = 8;

export function Popover({ anchor, onClose, title, width = 304, align = "start", tall = false, children, className = "" }: {
  anchor: HTMLElement | null;
  onClose: () => void;
  title?: string;
  width?: number;
  align?: "start" | "end";
  /** Tall panels (Attach): when they do not fit under the button, slide up over
   *  it and use the whole window height instead of scrolling in a small box. */
  tall?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<React.CSSProperties | null>(null);
  const [up, setUp] = useState(false); // opened above the button (it then grows upward)

  const place = useCallback(() => {
    if (!anchor || !anchor.isConnected) return;
    const r = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(width, vw - EDGE * 2);
    const left = Math.max(EDGE, Math.min(align === "end" ? r.right - w : r.left, vw - w - EDGE));
    // Full content height: the body scrolls inside the box, so add up the
    // parts (header + whole body) rather than reading the clipped box.
    const el = box.current;
    const natural = el
      ? Array.from(el.children).reduce((sum, c) => sum + (c as HTMLElement).scrollHeight, 0) + (el.offsetHeight - el.clientHeight)
      : 0;
    const below = vh - EDGE - (r.bottom + GAP);   // room under the button
    const above = r.top - GAP - EDGE;             // room over the button
    if (tall && natural > below) {
      const full = vh - EDGE * 2;
      const h = Math.min(natural || full, full);
      setPos({ left, width: w, top: Math.max(EDGE, vh - EDGE - h), maxHeight: full });
      setUp(false);
      return;
    }
    // Below if it fits, else above if it fits, else the roomier side (and scroll inside).
    const up = natural > below && (natural <= above || above > below);
    const room = Math.max(120, up ? above : below);
    const h = Math.min(natural || room, room);
    const top = up ? Math.max(EDGE, r.top - GAP - h) : r.bottom + GAP;
    setPos({ left, width: w, top, maxHeight: room });
    setUp(up);
  }, [anchor, width, align, tall]);

  useLayoutEffect(() => { place(); }, [place]);
  // Measure again once the content has rendered (its height decides up or down).
  useEffect(() => { const id = requestAnimationFrame(place); return () => cancelAnimationFrame(id); }, [place, children]);

  useEffect(() => {
    const onMove = () => place();
    const onDown = (e: MouseEvent) => {
      const t = e.target as Element;
      if (box.current?.contains(t) || anchor?.contains(t) || t.closest?.(".rt-options, .pop")) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // A dropdown list open inside this popover closes first.
      if (document.querySelector(".rt-options")) return;
      e.stopPropagation();
      onClose();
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
  }, [anchor, onClose, place]);

  if (!anchor || typeof document === "undefined") return null;
  return createPortal(
    <div ref={box} className={`pop${up ? " is-up" : ""}${pos ? " is-placed" : ""} ${className}`} role="dialog" aria-label={title} style={pos ?? { visibility: "hidden", top: 0, left: 0 }}>
      {title && (
        <div className="pop-head">
          <span />
          <h4>{title}</h4>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><IconClose size={16} /></button>
        </div>
      )}
      <div className="pop-body">{children}</div>
    </div>,
    document.body,
  );
}
