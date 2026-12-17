"use client";

// Light / dark mode button in the top bar (2026-12-16). Flips
// html[data-mode="dark"] and remembers the choice in the "rt-mode" cookie;
// the root layout reads that cookie on the server, so pages render in the
// right mode from the first paint (no flash).
import { useEffect, useState } from "react";

export function ModeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.dataset.mode === "dark");
  }, []);

  function toggle() {
    const next = !dark;
    const d = document.documentElement;
    // Colours fade across for a moment instead of snapping (see .mode-switching in theme-unify.css).
    d.classList.add("mode-switching");
    window.setTimeout(() => d.classList.remove("mode-switching"), 420);
    if (next) d.dataset.mode = "dark";
    else delete d.dataset.mode;
    document.cookie = `rt-mode=${next ? "dark" : "light"}; path=/; max-age=31536000; samesite=lax`;
    setDark(next);
  }

  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button type="button" className="mode-btn" onClick={toggle} aria-label={label} title={label} aria-pressed={dark}>
      {dark ? (
        // sun
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
        </svg>
      ) : (
        // moon
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20.2 14.6A8.4 8.4 0 0 1 9.4 3.8a8.4 8.4 0 1 0 10.8 10.8Z" />
        </svg>
      )}
    </button>
  );
}
