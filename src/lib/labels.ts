// Board label colours (same list as the database check in
// 20261130190000_board_menu_cards_inbox.sql). Names are what people see.
export const LABEL_COLORS = [
  { id: "green", name: "Green" },
  { id: "amber", name: "Yellow" },
  { id: "orange", name: "Orange" },
  { id: "red", name: "Red" },
  { id: "pink", name: "Pink" },
  { id: "violet", name: "Purple" },
  { id: "blue", name: "Blue" },
  { id: "teal", name: "Teal" },
  { id: "lime", name: "Lime" },
  { id: "slate", name: "Grey" },
] as const;

export type LabelColor = (typeof LABEL_COLORS)[number]["id"];
export const isLabelColor = (v: unknown): v is LabelColor => LABEL_COLORS.some((c) => c.id === v);
export type BoardLabel = { id: string; name: string; color: LabelColor };
