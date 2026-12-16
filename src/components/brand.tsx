// Rohtrello logo (same drawing as src/app/icon.svg) and small shared bits.
//
// The mark: an "R" built from the app itself. The stem is a board column,
// the bowl is a play button (video), and the leg is a yellow card sliding
// out (a card moving to the next list). Red tile = RohTre Media red.
// Our own drawing; it does not reuse Trello's or Atlassian's logo.

export const APP_NAME = "Rohtrello";
export const COMPANY = "RohTre Media";

export function LogoMark({ size = 28, animated = false }: { size?: number; animated?: boolean }) {
  // Parts carry class names so the theme can animate them: the tile pops in,
  // the column grows, the play button pops, the yellow card slides; a light
  // sweep (logo-shine, invisible unless animated) crosses the tile.
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={animated ? "logo logo-anim" : "logo"}>
      <rect className="logo-tile" width="32" height="32" rx="9" fill="#e11d2a" />
      <rect className="logo-stem" x="7.5" y="7" width="5.5" height="18" rx="2" fill="#fff" />
      <path className="logo-play" d="M16 8.2c0-.9 1-1.5 1.8-1l6.3 3.9c.7.5.7 1.5 0 2l-6.3 3.9c-.8.5-1.8-.1-1.8-1Z" fill="#fff" />
      <path className="logo-leg" d="M16.4 19.2h3.4c.4 0 .8.2 1 .5l3.6 4.6c.3.4 0 .9-.5.9h-3.4c-.4 0-.8-.2-1-.5l-3.6-4.6c-.3-.4 0-.9.5-.9Z" fill="#ffc23d" />
      {animated && <rect className="logo-shine" x="0" y="-4" width="7" height="40" fill="#fff" opacity="0.28" />}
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
