// RohTre Tasks logo (same drawing as src/app/icon.svg) and small shared bits.

export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#d4000f" />
      <rect x="5" y="5" width="22" height="5.5" rx="1.5" fill="#1b1722" />
      <path d="M9 10.5 L12.5 5 H15.5 L12 10.5 Z M15 10.5 L18.5 5 H21.5 L18 10.5 Z M21 10.5 L24.5 5 H27 V5.2 L23.8 10.5 Z" fill="#fff" />
      <path d="M11 26.5 V14 H17.4 a3.9 3.9 0 0 1 0 7.8 H11 M16.6 21.8 L21.6 26.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="wordmark">
      <LogoMark size={26} />
      <span>
        RohTre <b>Tasks</b>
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
