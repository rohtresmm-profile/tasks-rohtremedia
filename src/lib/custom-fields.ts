// Phase 4.7B: custom fields. Defined per board, shown on every card of it;
// each card keeps its own values (database: custom_fields,
// custom_field_options, card_field_values in 20261201130000_custom_fields.sql).
import type { LabelColor } from "./labels";

export const FIELD_TYPES = [
  { id: "text", name: "Text" },
  { id: "dropdown", name: "Dropdown" },
  { id: "member", name: "Member" },
  { id: "date", name: "Date" },
  { id: "checkbox", name: "Checkbox" },
  { id: "number", name: "Number" },
] as const;
export type FieldType = (typeof FIELD_TYPES)[number]["id"];
export const isFieldType = (v: unknown): v is FieldType => FIELD_TYPES.some((t) => t.id === v);

export const FIELD_NAME_MAX = 60;
export const OPTION_NAME_MAX = 60;
export const TEXT_VALUE_MAX = 1000;
export const NUMBER_MAX = 1e12;

export type FieldOption = { id: string; name: string; color: LabelColor };
export type CustomField = { id: string; name: string; type: FieldType; showOnFront: boolean; required: boolean; options: FieldOption[] };

/** A card's value for one field. Exactly one of the value parts is set. */
export type FieldValue = {
  fieldId: string;
  text: string | null;
  number: number | null;
  date: string | null;
  bool: boolean | null;
  optionId: string | null;
  memberId: string | null;
};
export type ValueInput =
  | { type: "text"; text: string }
  | { type: "number"; number: number }
  | { type: "date"; date: string }
  | { type: "checkbox"; bool: boolean }
  | { type: "dropdown"; optionId: string }
  | { type: "member"; memberId: string };

type Seed = { name: string; type: FieldType; showOnFront?: boolean; options?: { name: string; color: LabelColor }[] };

/** Fields every new board starts with (unless copied from a template). Neutral names. */
export const DEFAULT_FIELDS: Seed[] = [
  { name: "Thumbnail Instructions", type: "text" },
  { name: "Priority", type: "dropdown", showOnFront: true, options: [
    { name: "Highest", color: "red" }, { name: "High", color: "orange_dark" }, { name: "Medium", color: "amber_dark" },
    { name: "Low", color: "teal" }, { name: "Lowest", color: "blue" }, { name: "Not sure", color: "slate_dark" },
  ] },
  { name: "Editor", type: "member", showOnFront: true },
  { name: "Video Context", type: "text" },
  { name: "Intro Motion Graphics", type: "text" },
  { name: "Level", type: "dropdown", options: [
    { name: "Level 1", color: "teal_light" }, { name: "Level 2", color: "teal" }, { name: "Level 3", color: "teal_dark" },
  ] },
];

/** Offered under "Suggested fields" until the board has a field with that name. */
export const SUGGESTED_FIELDS: (Seed & { key: string })[] = [
  { key: "status", name: "Status", type: "dropdown", options: [
    { name: "Not started", color: "slate_light" }, { name: "In progress", color: "blue" }, { name: "Blocked", color: "red" }, { name: "Done", color: "green" },
  ] },
  { key: "risk", name: "Risk", type: "dropdown", options: [
    { name: "Low", color: "green" }, { name: "Medium", color: "amber" }, { name: "High", color: "red" },
  ] },
  { key: "effort", name: "Effort", type: "number" },
];

export const emptyValue = (v: FieldValue | undefined) =>
  !v || (v.text === null && v.number === null && v.date === null && v.bool === null && v.optionId === null && v.memberId === null);

/** Plain text, no control characters, single spaces kept as typed (new lines become spaces). */
export const cleanFieldText = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/ {2,}/g, " ").trim();
