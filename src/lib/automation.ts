// Automation rules: the catalogue of triggers and actions the database runs
// (supabase/migrations/20261202110000_automation_v2.sql), and how a rule
// reads as a sentence. Shared by the server actions and the Automation centre.

export type TriggerType =
  | "card_added_board" | "card_added_list" | "card_moved_into" | "card_moved_out" | "card_archived" | "card_unarchived"
  | "card_complete" | "card_incomplete" | "label_added" | "label_removed" | "member_added" | "member_removed"
  | "due_set" | "due_removed" | "item_checked" | "checklist_done" | "comment_added" | "link_added" | "field_set";
export type ActionType =
  | "move" | "copy" | "archive" | "complete" | "incomplete" | "add_label" | "remove_label"
  | "add_member" | "remove_member" | "set_due" | "remove_due" | "comment";

export type Trigger = { type: TriggerType; by: "anyone" | "me"; list?: string; label?: string; member?: string; field?: string };
export type Action = { type: ActionType; list?: string; place?: "top" | "bottom"; label?: string; member?: string; days?: number; text?: string };

/** What a trigger asks for: a list (required), or a label / member / field (optional: empty means any). */
export type Need = "list" | "label" | "member" | "field" | null;

export const TRIGGERS: Record<TriggerType, { need: Need }> = {
  card_added_board: { need: null }, card_added_list: { need: "list" }, card_moved_into: { need: "list" }, card_moved_out: { need: "list" },
  card_archived: { need: null }, card_unarchived: { need: null }, card_complete: { need: null }, card_incomplete: { need: null },
  label_added: { need: "label" }, label_removed: { need: "label" }, member_added: { need: "member" }, member_removed: { need: "member" },
  due_set: { need: null }, due_removed: { need: null }, item_checked: { need: null }, checklist_done: { need: null },
  comment_added: { need: null }, link_added: { need: null }, field_set: { need: "field" },
};

export const TRIGGER_GROUPS: { id: string; name: string; items: TriggerType[] }[] = [
  { id: "move", name: "Card move", items: ["card_added_board", "card_added_list", "card_moved_into", "card_moved_out", "card_archived", "card_unarchived"] },
  { id: "changes", name: "Card changes", items: ["card_complete", "card_incomplete", "label_added", "label_removed", "member_added", "member_removed"] },
  { id: "dates", name: "Dates", items: ["due_set", "due_removed"] },
  { id: "checklists", name: "Checklists", items: ["item_checked", "checklist_done"] },
  { id: "content", name: "Card content", items: ["comment_added", "link_added"] },
  { id: "fields", name: "Fields", items: ["field_set"] },
];

export const ACTION_GROUPS: { id: string; name: string; items: ActionType[] }[] = [
  { id: "move", name: "Move", items: ["move", "copy"] },
  { id: "status", name: "Status", items: ["complete", "incomplete", "archive"] },
  { id: "labels", name: "Labels", items: ["add_label", "remove_label"] },
  { id: "members", name: "Members", items: ["add_member", "remove_member"] },
  { id: "dates", name: "Dates", items: ["set_due", "remove_due"] },
  { id: "comment", name: "Comment", items: ["comment"] },
];

export const MAX_ACTIONS = 6;

// ---------------------------------------------------------------- sentences
/** A piece of a rule sentence: plain text, a bold word, or a chip naming a list, label, person or board. */
export type Piece = string | { b: string } | { chip: string; tone?: "board" | "label"; color?: string };

export type Names = {
  list: (id?: string) => { name: string; boardId: string; boardName: string } | null;
  label: (id?: string) => { name: string; color: string } | null;
  person: (id?: string) => string | null; // "maker" is handled here
  field: (id?: string) => string | null;
  boardId: string;
  makerName: string; // "you" or a name
};

const who = (n: Names, id?: string): Piece => (id === "maker" ? { b: n.makerName === "you" ? "me" : n.makerName } : id ? { chip: n.person(id) ?? "someone who left" } : { b: "anyone" });

export function triggerPieces(t: Trigger, n: Names): Piece[] {
  const list = (): Piece => ({ chip: n.list(t.list)?.name ?? "a deleted list" });
  const label = (): Piece[] => (t.label ? ["the ", { chip: n.label(t.label)?.name || "unnamed", tone: "label", color: n.label(t.label)?.color }, " label"] : [{ b: "any" }, " label"]);
  const by: Piece[] = [" by ", { b: t.by === "me" ? (n.makerName === "you" ? "me" : n.makerName) : "anyone" }];
  const s: Piece[] = (() => {
    switch (t.type) {
      case "card_added_board": return ["when a card is ", { b: "added to" }, " the board"];
      case "card_added_list": return ["when a card is ", { b: "added to" }, " list ", list()];
      case "card_moved_into": return ["when a card is ", { b: "moved into" }, " list ", list()];
      case "card_moved_out": return ["when a card is ", { b: "moved out of" }, " list ", list()];
      case "card_archived": return ["when a card is ", { b: "archived" }];
      case "card_unarchived": return ["when a card is ", { b: "restored" }, " from the archive"];
      case "card_complete": return ["when a card is ", { b: "marked complete" }];
      case "card_incomplete": return ["when a card is ", { b: "marked not complete" }];
      case "label_added": return ["when ", ...label(), " is ", { b: "added to" }, " a card"];
      case "label_removed": return ["when ", ...label(), " is ", { b: "removed from" }, " a card"];
      case "member_added": return ["when ", who(n, t.member), " is ", { b: "added to" }, " a card"];
      case "member_removed": return ["when ", who(n, t.member), " is ", { b: "removed from" }, " a card"];
      case "due_set": return ["when a due date is ", { b: "set" }, " on a card"];
      case "due_removed": return ["when a due date is ", { b: "removed" }, " from a card"];
      case "item_checked": return ["when a checklist item is ", { b: "checked" }];
      case "checklist_done": return ["when ", { b: "every checklist item" }, " on a card is done"];
      case "comment_added": return ["when a ", { b: "comment" }, " is posted on a card"];
      case "link_added": return ["when a ", { b: "link or file" }, " is added to a card"];
      case "field_set": return ["when ", t.field ? { chip: n.field(t.field) ?? "a deleted field" } : { b: "any custom field" }, " is ", { b: "set" }, " on a card"];
    }
  })();
  return [...s, ...by];
}

export function actionPieces(a: Action, n: Names): Piece[] {
  switch (a.type) {
    case "move":
    case "copy": {
      const l = n.list(a.list);
      return [{ b: a.type }, " the card to the ", { b: a.place ?? "top" }, " of list ", { chip: l?.name ?? "a deleted list" },
        ...(l && l.boardId !== n.boardId ? [" on board ", { chip: l.boardName, tone: "board" as const }] : [])];
    }
    case "archive": return [{ b: "archive" }, " the card"];
    case "complete": return [{ b: "mark" }, " the card complete"];
    case "incomplete": return [{ b: "mark" }, " the card not complete"];
    case "add_label": return [{ b: "add" }, " the ", { chip: n.label(a.label)?.name || "unnamed", tone: "label", color: n.label(a.label)?.color }, " label"];
    case "remove_label": return [{ b: "remove" }, " the ", { chip: n.label(a.label)?.name || "unnamed", tone: "label", color: n.label(a.label)?.color }, " label"];
    case "add_member": return [{ b: "add" }, " ", who(n, a.member), " to the card"];
    case "remove_member": return [{ b: "remove" }, " ", who(n, a.member), " from the card"];
    case "set_due": return [{ b: "set the due date" }, a.days === 0 ? " to now" : ` ${a.days ?? 1} day${a.days === 1 ? "" : "s"} from now`];
    case "remove_due": return [{ b: "remove" }, " the due date"];
    case "comment": return [{ b: "post the comment" }, " ", { chip: `"${(a.text ?? "").slice(0, 80)}${(a.text ?? "").length > 80 ? "…" : ""}"` }];
  }
}

export const piecesText = (p: Piece[]) => p.map((x) => (typeof x === "string" ? x : "b" in x ? x.b : x.chip)).join("");

/** Basic shape checks before saving (the database checks again). */
export function ruleProblem(t: Trigger | null, actions: Action[]): string | null {
  if (!t || !(t.type in TRIGGERS)) return "Pick a trigger.";
  if (TRIGGERS[t.type].need === "list" && !t.list) return "Pick the list for the trigger.";
  if (!actions.length) return "Add at least one action.";
  if (actions.length > MAX_ACTIONS) return `A rule has up to ${MAX_ACTIONS} actions.`;
  for (const a of actions) {
    if ((a.type === "move" || a.type === "copy") && !a.list) return "Pick a list to move or copy to.";
    if ((a.type === "add_label" || a.type === "remove_label") && !a.label) return "Pick a label.";
    if ((a.type === "add_member" || a.type === "remove_member") && !a.member) return "Pick a person.";
    if (a.type === "comment" && !a.text?.trim()) return "Write the comment.";
    if ((a.type === "move" || a.type === "copy") && a.list === t.list && (t.type === "card_added_list" || t.type === "card_moved_into")) {
      return "A rule cannot move or copy a card into the list it watches.";
    }
  }
  return null;
}
