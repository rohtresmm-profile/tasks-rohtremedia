"use client";

// Landing page motion (2026-12-17): the top bar turns from see-through (over
// the dark hero) to white with a hairline once the page scrolls.
import { useEffect, useState } from "react";

export function LandingNav({ children }: { children: React.ReactNode }) {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return <header className={`lz-nav${solid ? " is-solid" : ""}`}>{children}</header>;
}
