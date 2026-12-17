// Board backgrounds: our own colours, gradients and CSS-drawn patterns, plus
// photos from Unsplash (free to use under the Unsplash License; loaded from
// images.unsplash.com, nothing stored here). A board stores a short token (see the migration
// 20261130160000_board_background.sql); this file turns it into CSS.
import { tint } from "@/components/brand";

// thumb: a small version for pickers (photos); tone: one solid colour for small marks (planner chips).
export type BgPreset = { id: string; name: string; css: string; thumb?: string; tone?: string };

const C = (id: string, name: string, hex: string): BgPreset => ({ id, name, css: hex });
const G = (id: string, name: string, a: string, b: string, deg = 135): BgPreset => ({
  id, name, css: `linear-gradient(${deg}deg, ${a}, ${b})`,
});

export const BG_COLORS: BgPreset[] = [
  C("crimson", "Crimson", "#9d1621"),
  C("rohtre", "RohTre red", "#c4161f"),
  C("rust", "Rust", "#a2471a"),
  C("amber", "Amber", "#a86200"),
  C("forest", "Forest", "#25603f"),
  C("teal", "Teal", "#0f6461"),
  C("navy", "Navy", "#1f4685"),
  C("royal", "Royal", "#1f57c9"),
  C("plum", "Plum", "#4a2f86"),
  C("berry", "Berry", "#86224f"),
  C("slate", "Slate", "#3f4a5c"),
  C("graphite", "Graphite", "#2c2833"),
];

export const BG_GRADIENTS: BgPreset[] = [
  G("sunset", "Sunset", "#e11d2a", "#f29c00"),
  G("dusk", "Dusk", "#4a2f86", "#e11d2a"),
  G("ocean", "Ocean", "#1f57c9", "#0f7a73"),
  G("forest-g", "Woodland", "#1d5c38", "#0f6461"),
  G("night", "Night", "#1b1722", "#4a2f86"),
  G("peach", "Peach", "#ea580c", "#be185d"),
  G("lagoon", "Lagoon", "#0e7490", "#15803d"),
  G("berry-g", "Berry", "#86224f", "#4a2f86"),
  G("steel", "Steel", "#334155", "#0f172a", 160),
  G("ember", "Ember", "#9d1621", "#2c2833", 160),
  G("mint", "Mint", "#0f766e", "#1d4ed8"),
  G("gold", "Gold", "#a86200", "#9d1621"),
];

// Patterns: layered CSS gradients, drawn for Rohtrello.
export const BG_PATTERNS: BgPreset[] = [
  {
    id: "film", name: "Film strip",
    css: "repeating-linear-gradient(90deg, rgba(255,255,255,0.10) 0 14px, transparent 14px 34px) top / 100% 18px no-repeat, repeating-linear-gradient(90deg, rgba(255,255,255,0.10) 0 14px, transparent 14px 34px) bottom / 100% 18px no-repeat, linear-gradient(160deg, #2c2833, #1b1722)",
  },
  {
    id: "blueprint", name: "Studio grid",
    css: "linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px) 0 0 / 28px 28px, linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px) 0 0 / 28px 28px, linear-gradient(135deg, #1f4685, #142d58)",
  },
  {
    id: "dots", name: "Dots",
    css: "radial-gradient(rgba(255,255,255,0.16) 1.5px, transparent 1.6px) 0 0 / 22px 22px, linear-gradient(135deg, #4a2f86, #2c1f55)",
  },
  {
    id: "slate", name: "Slate stripes",
    css: "repeating-linear-gradient(-45deg, rgba(255,255,255,0.05) 0 18px, transparent 18px 36px), linear-gradient(150deg, #3a3542, #1b1722)",
  },
  {
    id: "glow", name: "Glow",
    css: "radial-gradient(circle at 20% 15%, rgba(242,156,0,0.55), transparent 45%), radial-gradient(circle at 85% 80%, rgba(225,29,42,0.6), transparent 50%), linear-gradient(135deg, #4a2f86, #1b1722)",
  },
  {
    id: "aurora", name: "Aurora",
    css: "radial-gradient(ellipse at 10% 0%, rgba(34,197,94,0.45), transparent 55%), radial-gradient(ellipse at 90% 100%, rgba(14,116,144,0.6), transparent 55%), linear-gradient(160deg, #0f1f2e, #102a2a)",
  },
  {
    id: "rings", name: "Rings",
    css: "repeating-radial-gradient(circle at 100% 100%, rgba(255,255,255,0.07) 0 2px, transparent 2px 40px), linear-gradient(135deg, #0f6461, #1f4685)",
  },
  {
    id: "rec", name: "On air",
    css: "radial-gradient(circle at 92% 12%, rgba(255,255,255,0.18) 0 10px, transparent 11px), repeating-linear-gradient(0deg, rgba(0,0,0,0.12) 0 2px, transparent 2px 6px), linear-gradient(135deg, #c4161f, #7d121b)",
  },
];

// Photos (Unsplash). A light dark veil keeps the board name and lists readable on bright photos.
const U = (id: string, name: string, photo: string, tone: string): BgPreset => {
  const src = (w: number) => `https://images.unsplash.com/photo-${photo}?auto=format&fit=crop&w=${w}&q=70`;
  return {
    id, name, tone,
    css: `linear-gradient(rgba(0,0,0,0.18), rgba(0,0,0,0.18)), url("${src(1920)}") center / cover no-repeat, ${tone}`,
    thumb: `url("${src(320)}") center / cover no-repeat, ${tone}`,
  };
};
export const BG_PHOTOS: BgPreset[] = [
  U("ph-clouds", "Above the clouds", "1506905925346-21bda4d32df4", "#5a5f7a"),
  U("ph-valley", "Misty valley", "1470071459604-3b5ec3a7fe05", "#4f6b45"),
  U("ph-alpine", "Alpine lake", "1501785888041-af3ef285b470", "#1f8a8a"),
  U("ph-forest", "Forest path", "1441974231531-c6227db76b6e", "#3f5a2e"),
  U("ph-hills", "Hazy hills", "1469474968028-56623f02e42e", "#5d6240"),
  U("ph-desert", "Desert road", "1500530855697-b586d89ba3ee", "#9a4a2a"),
  U("ph-milkyway", "Milky Way", "1519681393784-d120267933ba", "#2b3560"),
  U("ph-beach", "Beach sunrise", "1507525428034-b723cf961d3e", "#4a9aa8"),
  U("ph-moraine", "Mountain lake", "1493246507139-91e8fad9978e", "#2e6f7a"),
  U("ph-peaks", "Red peaks", "1477346611705-65d1883cee1e", "#5a2a3a"),
  U("ph-wave", "Ocean wave", "1518837695005-2083093ee35b", "#2f5a6a"),
  U("ph-violet", "Violet haze", "1557682250-33bd709cbe85", "#6a35a8"),
  U("ph-pastel", "Pastel glow", "1579546929518-9e396f3cc809", "#b85a9a"),
  U("ph-green", "Green hills", "1472214103451-9374bd1c798e", "#4a7a2a"),
  U("ph-view", "Valley view", "1464822759023-fed622ff2c3b", "#3a5a7a"),
  U("ph-falls", "Waterfall", "1433086966358-54859d0ed716", "#2f5a35"),
  U("ph-tree", "Lone tree", "1502082553048-f009c37129b9", "#3a6a8a"),
  U("ph-nightsea", "Night sea", "1534447677768-be436bb09401", "#1c2440"),
  U("ph-pines", "Snowy pines", "1520962922320-2038eebab146", "#3a4a4a"),
];

const ALL = [...BG_COLORS, ...BG_GRADIENTS, ...BG_PATTERNS, ...BG_PHOTOS];

/** The small version of a background for pickers and previews (photos load a small image). */
export function boardBgThumb(token: string | null | undefined, code: string): string {
  if (token?.startsWith("p:")) {
    const p = ALL.find((x) => x.id === token.slice(2));
    if (p?.thumb) return p.thumb;
  }
  return boardBg(token, code);
}

/** One solid colour for a board (for thin marks such as planner chips): a photo's main tone, else the background. */
export function boardTone(token: string | null | undefined, code: string): string {
  if (token?.startsWith("p:")) {
    const p = ALL.find((x) => x.id === token.slice(2));
    if (p?.tone) return p.tone;
  }
  return boardBg(token, code);
}
const HEX = /^#[0-9a-f]{6}$/;

/** The CSS `background` for a board. Unknown or empty tokens fall back to the board-code colour. */
export function boardBg(token: string | null | undefined, code: string): string {
  if (token) {
    if (token.startsWith("p:")) {
      const p = ALL.find((x) => x.id === token.slice(2));
      if (p) return p.css;
    } else if (token.startsWith("c:") && HEX.test(token.slice(2))) {
      return token.slice(2);
    } else if (token.startsWith("g:")) {
      const [a, b, deg] = token.slice(2).split(",");
      const n = Number(deg);
      if (HEX.test(a) && HEX.test(b) && Number.isInteger(n) && n >= 0 && n <= 360) return `linear-gradient(${n}deg, ${a}, ${b})`;
    }
  }
  return tint(code);
}

/** True when a board's background is pale (a light custom colour or gradient),
 *  so white text on it would vanish: the board page and the sidebar chip then
 *  switch to dark text / a darker bar. Photos and the presets are all dark. */
export function boardBgIsLight(token: string | null | undefined): boolean {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  if (!token) return false;
  if (token.startsWith("c:") && HEX.test(token.slice(2))) return lum(token.slice(2)) > 0.45;
  if (token.startsWith("g:")) {
    const [a, b] = token.slice(2).split(",");
    if (HEX.test(a ?? "") && HEX.test(b ?? "")) return (lum(a) + lum(b)) / 2 > 0.45;
  }
  return false;
}

/** Same rule as the database check: only these token shapes can be saved. */
export function isBgToken(v: unknown): v is string {
  if (typeof v !== "string") return false;
  if (v.startsWith("p:")) return ALL.some((x) => x.id === v.slice(2));
  if (v.startsWith("c:")) return HEX.test(v.slice(2));
  if (v.startsWith("g:")) {
    const [a, b, deg] = v.slice(2).split(",");
    const n = Number(deg);
    return HEX.test(a ?? "") && HEX.test(b ?? "") && Number.isInteger(n) && n >= 0 && n <= 360 && String(n) === deg;
  }
  return false;
}
