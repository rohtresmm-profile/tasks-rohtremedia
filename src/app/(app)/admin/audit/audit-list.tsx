// One row per admin action, in plain words. Used by the overview and /admin/audit.
import { fmtAgo, fmtDateTime } from "@/lib/format";
import type { Json } from "@/lib/database.types";

const WORDS: Record<string, string> = {
  "invite.create": "invited",
  "invite.renew": "made a new invite code for",
  "invite.cancel": "cancelled the invite for",
  "user.update": "edited",
  "user.password_reset": "set a temporary password for",
  "user.suspend": "suspended",
  "user.reactivate": "reactivated",
  "user.make_admin": "made admin:",
  "user.remove_admin": "removed admin rights from",
  "user.delete": "deleted",
  "board.create": "created board",
  "board.update": "edited board",
  "board.archive": "archived board",
  "board.restore": "restored board",
  "board.member_set": "gave board access to",
  "board.member_remove": "removed board access for",
};

export type AuditRow = { id: number; at: string; actor_label: string; action: string; target_label: string; details: Json };

function extra(details: Json): string {
  if (!details || typeof details !== "object" || Array.isArray(details)) return "";
  return Object.entries(details)
    .filter(([, v]) => typeof v === "string" || typeof v === "number")
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`)
    .join(" · ");
}

export function AuditList({ rows }: { rows: AuditRow[] }) {
  if (rows.length === 0) return <p className="muted-sm">Nothing yet. Changes made in the admin panel show up here.</p>;
  return (
    <ol className="audit">
      {rows.map((r) => {
        const more = extra(r.details);
        return (
          <li key={r.id}>
            <span className={`audit-dot audit-${r.action.split(".")[0]}`} />
            <div className="audit-text">
              <p><b>{r.actor_label || "Someone"}</b> {WORDS[r.action] ?? r.action} <b>{r.target_label}</b></p>
              {more && <p className="audit-more">{more}</p>}
            </div>
            <time dateTime={r.at} title={fmtDateTime(r.at)}>{fmtAgo(r.at)}</time>
          </li>
        );
      })}
    </ol>
  );
}
