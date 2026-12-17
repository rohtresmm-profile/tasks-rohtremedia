"use client";

// Landing page motion (2026-12-17): at the top of the page the menu floats as
// a rounded white pill; once the page scrolls it widens into a full-width bar
// stuck to the top (theme in landing.css, .lz-nav / .is-solid).
import { useEffect, useState } from "react";

export function LandingNav({ children }: { children: React.ReactNode }) {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return <header className={`lz-nav${solid ? " is-solid" : ""}`}>{children}</header>;
}
