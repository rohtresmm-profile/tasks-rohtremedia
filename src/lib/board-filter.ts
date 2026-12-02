"use client";

// Board card filter (press F, or the Filter button in the board bar).
// One small store shared by the Filter panel (board bar) and the board itself.
// Within a group any choice matches (OR); groups combine (AND). "Exact match"
// makes labels and members need every choice instead of any.
import { useSyncExternalStore } from "react";

export type DueFilter = "none" | "overdue" | "day" | "week" | "month";
export type ActivityFilter = "week" | "2weeks" | "4weeks" | "quiet";
export type BoardFilter = {
  keyword: string;
  noMembers: boolean;
  members: string[]; // user ids (may include your own id for "assigned to me")
  complete: boolean;
  notComplete: boolean;
  due: DueFilter[];
  noLabels: boolean;
  labels: string[];
  activity: ActivityFilter[];
  exact: boolean;
};

export const EMPTY_FILTER: BoardFilter = {
  keyword: "", noMembers: false, members: [], complete: false, notComplete: false, due: [], noLabels: false, labels: [], activity: [], exact: false,
};

let state: { boardId: string; filter: BoardFilter; open: boolean } = { boardId: "", filter: EMPTY_FILTER, open: false };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function setFilter(boardId: string, next: BoardFilter | ((f: BoardFilter) => BoardFilter)) {
  const cur = state.boardId === boardId ? state.filter : EMPTY_FILTER;
  state = { ...state, boardId, filter: typeof next === "function" ? next(cur) : next };
  emit();
}
export function setFilterOpen(boardId: string, open: boolean) {
  state = state.boardId === boardId ? { ...state, open } : { boardId, filter: EMPTY_FILTER, open };
  emit();
}

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const SERVER = { boardId: "", filter: EMPTY_FILTER, open: false };

export function useBoardFilter(boardId: string): { filter: BoardFilter; open: boolean } {
  const s = useSyncExternalStore(subscribe, () => state, () => SERVER);
  return s.boardId === boardId ? { filter: s.filter, open: s.open } : { filter: EMPTY_FILTER, open: false };
}

export function activeCount(f: BoardFilter): number {
  return (f.keyword.trim() ? 1 : 0) + (f.noMembers ? 1 : 0) + f.members.length + (f.complete ? 1 : 0) + (f.notComplete ? 1 : 0)
    + f.due.length + (f.noLabels ? 1 : 0) + f.labels.length + f.activity.length;
}

export type FilterCard = {
  title: string; code: string; labelIds: string[]; memberIds: string[]; due: string | null; complete: boolean; activeAt: string | null;
  fieldText: string[];
};

const DAY = 86_400_000;

export function cardMatches(c: FilterCard, f: BoardFilter, ctx: { labelName: (id: string) => string; personName: (id: string) => string; now?: number }): boolean {
  const now = ctx.now ?? Date.now();
  const kw = f.keyword.trim().toLowerCase();
  if (kw) {
    const hay = [c.title, c.code, ...c.labelIds.map(ctx.labelName), ...c.memberIds.map(ctx.personName), ...c.fieldText].join(" ").toLowerCase();
    if (!kw.split(/\s+/).every((w) => hay.includes(w))) return false;
  }

  // members
  if (f.noMembers || f.members.length) {
    const none = f.noMembers && c.memberIds.length === 0;
    const some = f.members.length > 0 && (f.exact ? f.members.every((m) => c.memberIds.includes(m)) : f.members.some((m) => c.memberIds.includes(m)));
    if (!none && !some) return false;
  }

  // status
  if (f.complete !== f.notComplete && c.complete !== f.complete) return false;

  // due date
  if (f.due.length) {
    const t = c.due ? new Date(c.due).getTime() : null;
    const ok = f.due.some((d) => {
      if (d === "none") return t === null;
      if (t === null) return false;
      if (d === "overdue") return t < now && !c.complete;
      const span = d === "day" ? DAY : d === "week" ? 7 * DAY : 30 * DAY;
      return t >= now && t <= now + span;
    });
    if (!ok) return false;
  }

  // labels
  if (f.noLabels || f.labels.length) {
    const none = f.noLabels && c.labelIds.length === 0;
    const some = f.labels.length > 0 && (f.exact ? f.labels.every((l) => c.labelIds.includes(l)) : f.labels.some((l) => c.labelIds.includes(l)));
    if (!none && !some) return false;
  }

  // activity
  if (f.activity.length) {
    const t = c.activeAt ? new Date(c.activeAt).getTime() : 0;
    const ok = f.activity.some((a) => (a === "quiet" ? t < now - 28 * DAY : t >= now - (a === "week" ? 7 : a === "2weeks" ? 14 : 28) * DAY));
    if (!ok) return false;
  }
  return true;
}
