"use client";

// 03 Number counter (2026-12-24): when a number changes, it counts to the new
// value instead of jumping. Starts from whatever is on screen, so a second
// change mid-count simply carries on to the newest value. The first render
// shows the real number (no flash of 0, same as the server's HTML).
import { useEffect, useRef, useState } from "react";

export function CountUp({ value, format, duration = 650 }: { value: number; format?: (n: number) => string; duration?: number }) {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);
  useEffect(() => {
    const from = shownRef.current;
    if (from === value) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { shownRef.current = value; setShown(value); return; }
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const n = t === 1 ? value : from + (value - from) * eased;
      shownRef.current = n;
      setShown(n);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  const n = Number.isInteger(value) ? Math.round(shown) : shown;
  return <span className="count-up">{format ? format(n) : n.toLocaleString("en-IN")}</span>;
}
