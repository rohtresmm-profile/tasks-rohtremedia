"use client";

// A thin red line under the top bar while the next page loads (2026-12-17).
// Page changes keep the current page on screen until the next one is ready
// (no loading skeletons), so this line is the only sign that something is
// happening: it starts when an in-app link is clicked, creeps forward, and
// finishes with a quick fill-and-fade when the new address is shown.
import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

type Phase = "idle" | "run" | "done";

export function NavProgress() {
  const path = usePathname();
  const search = useSearchParams();
  const [phase, setPhaseState] = useState<Phase>("idle");
  const phaseRef = useRef<Phase>("idle");
  const timers = useRef<number[]>([]);
  const setPhase = (p: Phase) => { phaseRef.current = p; setPhaseState(p); };

  const clear = () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current = []; };

  // a new address means the page arrived: finish the line
  useEffect(() => {
    if (phaseRef.current !== "run") return;
    clear();
    setPhase("done");
    timers.current.push(window.setTimeout(() => setPhase("idle"), 320));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, search]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      // same page (or only a card / anchor change on it): no line
      if (url.pathname === location.pathname) return;
      clear();
      setPhase("run");
      timers.current.push(window.setTimeout(() => setPhase("idle"), 12_000)); // never stuck
    };
    // capture phase: Next's <Link> cancels the click itself, so listen before it does
    document.addEventListener("click", onClick, true);
    return () => { document.removeEventListener("click", onClick, true); clear(); };
  }, []);

  return <div className={`nav-progress is-${phase}`} aria-hidden="true"><i /></div>;
}
