"use client";

// Floating panel anchored to a button, like Trello's popovers. Rendered at the
// page root so the card window never clips it. Always opens just below the
// button and grows to the right from its left edge ("end": from its right
// edge, for buttons at the right side). When the room below is too small, the
// scrolling area around the button (for example the card column) scrolls up
// first to make room, so the popup still opens below; it then scrolls inside
// itself if needed. Only when nothing can scroll does it slide up to stay on
// screen. Closes on Esc (before the card does) and on a click outside
// (the button and dropdown lists count as inside).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconClose } from "@/components/icons";

const GAP = 6;
const EDGE = 8;
const MIN_BELOW = 360; // room wanted below the button before scrolling to make more

/** The nearest ancestor that scrolls vertically, or null. */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === "auto" || oy === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

export function Popover({ anchor, onClose, title, width = 304, align = "start", children, className = "" }: {
  anchor: HTMLElement | null;
  onClose: () => void;
  title?: string;
  width?: number;
  align?: "start" | "end";
  children: React.ReactNode;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<React.CSSProperties | null>(null);
  const scrolled = useRef(false); // scroll to make room only once per opening

  const place = useCallback(() => {
    if (!anchor || !anchor.isConnected) return;
    const r = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(width, vw - EDGE * 2);
    const left = Math.max(EDGE, Math.min(align === "end" ? r.right - w : r.left, vw - w - EDGE));
    const natural = Math.min(box.current?.scrollHeight ?? 0, vh - EDGE * 2);
    let top = r.bottom + GAP;
    const below = vh - EDGE - top;
    if (natural > 0 && below < Math.min(natural, MIN_BELOW) && !scrolled.current) {
      // Make room: scroll the nearest scrolling area so the button moves up.
      scrolled.current = true;
      const need = Math.min(natural, MIN_BELOW) - below;
      const area = scrollParent(anchor);
      if (area) {
        const can = area.scrollHeight - area.clientHeight - area.scrollTop;
        const room = Math.min(need, can, Math.max(0, r.top - EDGE - 60)); // keep the button on screen
        if (room > 4) { area.scrollBy({ top: room }); return; } // the scroll event places it again
      }
    }
    if (top + natural > vh - EDGE && vh - EDGE - top < MIN_BELOW) top = Math.max(EDGE, vh - EDGE - natural); // nothing could scroll
    setPos({ left, width: w, top, maxHeight: vh - EDGE - top });
  }, [anchor, width, align]);

  useLayoutEffect(() => { scrolled.current = false; place(); }, [place]);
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
    <div ref={box} className={`pop ${className}`} role="dialog" aria-label={title} style={pos ?? { visibility: "hidden", top: 0, left: 0 }}>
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
