// Board backgrounds: our own colours, gradients and CSS-drawn patterns.
// No image files and nothing copied from other sites; patterns are drawn with
// CSS gradients. A board stores a short token (see the migration
// 20261130160000_board_background.sql); this file turns it into CSS.
import { tint } from "@/components/brand";

export type BgPreset = { id: string; name: string; css: string };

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

const ALL = [...BG_COLORS, ...BG_GRADIENTS, ...BG_PATTERNS];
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
