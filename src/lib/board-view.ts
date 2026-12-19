// Board views (owner, 2026-12-19): which view a board shows, read from ?view=.
// Kept out of the client component so the server page can use it too.
export type BoardView = "board" | "table" | "timeline" | "dashboard";
export const VIEW_IDS: BoardView[] = ["board", "table", "timeline", "dashboard"];
export const isView = (v: unknown): v is BoardView => VIEW_IDS.includes(v as BoardView);
