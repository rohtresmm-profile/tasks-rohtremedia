// The usual video pipeline. New boards start with these lists; the last two
// carry the Ready gate (phase 4) and the Done flag (15-day clean-up, phase 6).
import type { Database } from "./database.types";

export type ListKind = Database["public"]["Enums"]["list_kind"];

export const DEFAULT_LISTS: [string, ListKind][] = [
  ["Ideas", "normal"],
  ["Scripting", "normal"],
  ["Voice-over", "normal"],
  ["Editing", "normal"],
  ["Review", "normal"],
  ["Ready to publish", "ready"],
  ["Published", "done"],
];

export function defaultListRows(boardId: string) {
  return DEFAULT_LISTS.map(([name, kind], i) => ({ board_id: boardId, name, kind, position: (i + 1) * 1024 }));
}
