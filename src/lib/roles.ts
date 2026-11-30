// The three board roles, with the words people see (used by dropdowns on
// server and client pages).
export type RoleOption = { value: string; label: string; hint?: string };
export const ROLE_OPTIONS: RoleOption[] = [
  { value: "manager", label: "Manager", hint: "Runs the board, adds people" },
  { value: "editor", label: "Editor", hint: "Adds and moves cards" },
  { value: "client", label: "Client", hint: "Views only" },
];
