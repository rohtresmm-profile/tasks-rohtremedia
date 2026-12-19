"use client";

// Rohtrello card flight (owner, 2026-12-19): while a card is dragged it
// swings with the speed of your hand, like a real card held at the top,
// and settles to a small resting tilt when you stop. The angle is written
// to the CSS variable --drag-tilt on <html>; theme-standard.css uses it.
import { useCallback, useEffect, useRef } from "react";

const REST = 2;    // resting tilt in degrees
const MAX = 9;     // biggest swing either way

export function useCardSway() {
  const raf = useRef(0);
  const off = useRef<(() => void) | null>(null);

  const stop = useCallback(() => {
    cancelAnimationFrame(raf.current);
    off.current?.();
    off.current = null;
    document.documentElement.style.removeProperty("--drag-tilt");
  }, []);

  const start = useCallback(() => {
    stop();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let lastX: number | null = null;
    let lastT = performance.now();
    let target = 0;
    let tilt = 0;
    const move = (e: PointerEvent | MouseEvent | TouchEvent) => {
      const x = "touches" in e ? e.touches[0]?.clientX ?? lastX ?? 0 : e.clientX;
      const now = performance.now();
      if (lastX !== null) {
        const v = (x - lastX) / Math.max(8, now - lastT); // px per ms
        target = Math.max(-MAX, Math.min(MAX, v * 14));
      }
      lastX = x; lastT = now;
    };
    const tick = () => {
      target *= 0.86;                   // the push fades when the hand slows
      tilt += (target - tilt) * 0.18;   // spring toward it
      document.documentElement.style.setProperty("--drag-tilt", `${(REST + tilt).toFixed(2)}deg`);
      raf.current = requestAnimationFrame(tick);
    };
    window.addEventListener("mousemove", move, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    off.current = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("touchmove", move);
    };
    raf.current = requestAnimationFrame(tick);
  }, [stop]);

  useEffect(() => stop, [stop]);
  return { start, stop };
}
