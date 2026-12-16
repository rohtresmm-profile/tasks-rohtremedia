// Rohtrello logo (same drawing as src/app/icon.svg) and small shared bits.
//
// The mark: an "R" built from the app itself. The stem is a board column,
// the bowl is a play button (video), and the leg is a yellow card sliding
// out (a card moving to the next list). Red tile = RohTre Media red.
// Our own drawing; it does not reuse Trello's or Atlassian's logo.

export const APP_NAME = "Rohtrello";
export const COMPANY = "RohTre Media";

export function LogoMark({ size = 28, animated = false }: { size?: number; animated?: boolean }) {
  // Animated (top bar, landing): the cards slide in one by one, then every few
  // seconds the middle card glides forward and back. Static marks nudge on hover.
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={animated ? "logo logo-anim" : "logo"}>
      <rect className="logo-tile" width="32" height="32" rx="9" fill="#4f7f68" />
      <rect className="logo-bar logo-b1" x="8" y="8.4" width="9.5" height="4.4" rx="2.2" fill="#fff" />
      <rect className="logo-bar logo-b2" x="8" y="13.8" width="16" height="4.4" rx="2.2" fill="#fff" />
      <rect className="logo-bar logo-b3" x="8" y="19.2" width="9.5" height="4.4" rx="2.2" fill="#d9a441" />
    </svg>
  );
}

/** Logo + name. `by` adds the "by RohTre Media" line under the name. */
export function Wordmark({ size = 28, by = false, animated = false }: { size?: number; by?: boolean; animated?: boolean }) {
  return (
    <span className={`wordmark${by ? " wordmark-by" : ""}`}>
      <LogoMark size={size} animated={animated} />
      <span className="wordmark-text">
        <b>{APP_NAME}</b>
        {by && <small>by {COMPANY}</small>}
      </span>
    </span>
  );
}

/** Initials avatar with a stable colour per person. */
export function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  const clean = name.trim() || "?";
  const parts = clean.split(/[\s@._-]+/).filter(Boolean);
  const initials = ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.4, background: tint(clean) }} title={clean}>
      {initials}
    </span>
  );
}

// Board backgrounds and avatars: deep, calm tones that carry white text.
// Our own set (crimson, forest, plum, rust, navy, teal, graphite, berry).
export const TINTS = ["#9d1621", "#25603f", "#4a2f86", "#a2471a", "#1f4685", "#0f6461", "#2c2833", "#86224f"];

export function tint(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return TINTS[h % TINTS.length];
}

/** Success / error line shown at the top of a page after a form. */
export function Flash({ ok, error }: { ok?: string; error?: string }) {
  if (!ok && !error) return null;
  return (
    <div className={`flash ${error ? "flash-bad" : "flash-ok"}`} role={error ? "alert" : "status"}>
      {error || ok}
    </div>
  );
}
