// The people on a board, as overlapping avatars next to Share (like Trello).
// Built from board_members, so anyone added later (Share, invite link, Admin
// panel) shows up on its own. Managers and admins carry a small badge;
// hovering an avatar names the person and their role.
import { Avatar } from "@/components/brand";
import { IconShield } from "@/components/icons";

export type BoardPerson = { id: string; name: string; role: "admin" | "manager" | "editor" | "client" };

const ORDER = ["admin", "manager", "editor", "client"];
const ROLE = { admin: "Admin", manager: "Manager", editor: "Editor", client: "Client" } as const;
const SHOW = 5;

export function BoardAvatars({ people, meId }: { people: BoardPerson[]; meId: string }) {
  if (people.length === 0) return null;
  const sorted = [...people].sort((a, b) =>
    Number(b.id === meId) - Number(a.id === meId) || ORDER.indexOf(a.role) - ORDER.indexOf(b.role) || a.name.localeCompare(b.name));
  const shown = sorted.slice(0, SHOW);
  const rest = sorted.slice(SHOW);
  return (
    <div className="bp-stack" aria-label={`${people.length} ${people.length === 1 ? "person" : "people"} on this board`} role="group">
      {shown.map((p, i) => (
        <span key={p.id} className="bp-person" style={{ zIndex: SHOW - i }} title={`${p.name}${p.id === meId ? " (you)" : ""} · ${ROLE[p.role]}`}>
          <Avatar name={p.name} size={30} />
          {(p.role === "admin" || p.role === "manager") && (
            <span className={`bp-badge bp-${p.role}`} aria-hidden="true"><IconShield size={9} /></span>
          )}
        </span>
      ))}
      {rest.length > 0 && (
        <span className="bp-more" title={rest.map((p) => `${p.name} · ${ROLE[p.role]}`).join("\n")}>+{rest.length}</span>
      )}
    </div>
  );
}
