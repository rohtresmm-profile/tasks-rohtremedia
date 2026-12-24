"use client";

// 07 Icon morphing (2026-12-24): one icon turns into the next (copy → tick,
// empty star → filled star). Both icons sit on the same spot; the old one
// shrinks, turns and blurs away while the new one grows in. CSS transitions,
// so a quick second click reverses it from wherever it is.
export function MorphIcon({ on, off, onIcon, size = 16 }: { on: boolean; off: React.ReactNode; onIcon: React.ReactNode; size?: number }) {
  return (
    <span className={`morph${on ? " is-on" : ""}`} style={{ width: size, height: size }} aria-hidden="true">
      <span className="morph-a">{off}</span>
      <span className="morph-b">{onIcon}</span>
    </span>
  );
}
