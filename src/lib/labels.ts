// Board label colours (same list as the database check in
// 20261201120000_labels_palette.sql). 10 hues in three shades, laid out as a
// 5 x 6 grid like the colour picker shows them, plus "none" (Remove color:
// the label keeps its title and shows in neutral grey). Every swatch has a
// text colour with at least 4.5:1 contrast. The 10 colours from phase 4.5B
// keep their ids as the regular shade.
export const LABEL_HUES = [
  { id: "green", name: "Green", pattern: "stripes" },
  { id: "amber", name: "Yellow", pattern: "dots" },
  { id: "orange", name: "Orange", pattern: "lines" },
  { id: "red", name: "Red", pattern: "back-stripes" },
  { id: "violet", name: "Purple", pattern: "cross" },
  { id: "blue", name: "Blue", pattern: "columns" },
  { id: "teal", name: "Teal", pattern: "grid" },
  { id: "lime", name: "Lime", pattern: "steps" },
  { id: "pink", name: "Pink", pattern: "checks" },
  { id: "slate", name: "Grey", pattern: "wide" },
] as const;

const SWATCHES = [
  // row 1-3: green, yellow, orange, red, purple (dark, regular, light)
  ["green_dark", "Dark green", "#1d6b47"], ["amber_dark", "Dark yellow", "#7a5c00"], ["orange_dark", "Dark orange", "#93420f"], ["red_dark", "Dark red", "#8e1c22"], ["violet_dark", "Dark purple", "#4d3196"],
  ["green", "Green", "#2f9e64"], ["amber", "Yellow", "#e0a92c"], ["orange", "Orange", "#ea7a2e"], ["red", "Red", "#c93c3c"], ["violet", "Purple", "#7b59cf"],
  ["green_light", "Light green", "#8ed8ae"], ["amber_light", "Light yellow", "#f6d77a"], ["orange_light", "Light orange", "#f7b47e"], ["red_light", "Light red", "#f19a95"], ["violet_light", "Light purple", "#c7b4f2"],
  // row 4-6: blue, teal, lime, pink, grey
  ["blue_dark", "Dark blue", "#1d437f"], ["teal_dark", "Dark teal", "#0c5c53"], ["lime_dark", "Dark lime", "#46661a"], ["pink_dark", "Dark pink", "#8c1e54"], ["slate_dark", "Dark grey", "#3a404d"],
  ["blue", "Blue", "#3f73d6"], ["teal", "Teal", "#1f9d8f"], ["lime", "Lime", "#7fb83a"], ["pink", "Pink", "#d9579a"], ["slate", "Grey", "#7c8594"],
  ["blue_light", "Light blue", "#a0bff3"], ["teal_light", "Light teal", "#8fd9cf"], ["lime_light", "Light lime", "#c6e494"], ["pink_light", "Light pink", "#f3a8cc"], ["slate_light", "Light grey", "#c5cad3"],
] as const;

export type LabelColor = (typeof SWATCHES)[number][0] | "none";

/** The 30 swatches in grid order (5 per row). */
export const LABEL_COLORS: { id: LabelColor; name: string; hex: string }[] = SWATCHES.map(([id, name, hex]) => ({ id, name, hex }));
export const NO_COLOR = { id: "none" as const, name: "No colour", hex: "" };

export const isLabelColor = (v: unknown): v is LabelColor => v === "none" || LABEL_COLORS.some((c) => c.id === v);
export const colorName = (c: LabelColor) => (c === "none" ? NO_COLOR.name : LABEL_COLORS.find((x) => x.id === c)?.name ?? c);
/** "green_dark" -> "green" (the hue decides the colourblind pattern). */
export const hueOf = (c: LabelColor) => (c === "none" ? "none" : c.replace(/_(dark|light)$/, ""));

export type BoardLabel = { id: string; name: string; color: LabelColor };

/** Phase 4.7A: labels every new board starts with (unless copied from a template). Neutral workflow names. */
export const DEFAULT_LABELS: { name: string; color: LabelColor }[] = [
  { name: "Needs Review", color: "amber" },
  { name: "Feedback Given", color: "orange" },
  { name: "Output Added", color: "green" },
  { name: "Tier A", color: "blue_dark" },
  { name: "Tier B", color: "blue" },
  { name: "Tier C", color: "blue_light" },
];
