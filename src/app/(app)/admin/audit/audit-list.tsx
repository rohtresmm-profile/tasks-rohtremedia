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
  "board.delete": "deleted board",
  "board.member_set": "gave board access to",
  "board.member_remove": "removed board access for",
  "api_key.create": "made the API key",
  "api_key.revoke": "revoked the API key",
  "integration.key": "changed the key for",
  "integration.options": "changed the settings of",
  "integration.remove": "removed the key for",
  "webhook.create": "added the webhook",
  "webhook.on": "switched on the webhook",
  "webhook.off": "switched off the webhook",
  "webhook.delete": "deleted the webhook",
  "webhook.test": "sent a test event to",
  "webhook.retry": "re-sent a webhook delivery",
};

export type AuditRow = { id: number; at: string; actor_id?: string | null; actor_label: string; action: string; target_label: string; details: Json };

// Readable words for an action nobody added to WORDS yet ("board.close" -> "close board").
const fallback = (action: string) => { const [what, verb = ""] = action.split("."); return `${verb.replace(/_/g, " ")} ${what}`.trim(); };

function extra(details: Json): string {
  if (!details || typeof details !== "object" || Array.isArray(details)) return "";
  return Object.entries(details)
    .filter(([, v]) => typeof v === "string" || typeof v === "number")
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`)
    .join(" · ");
}

// names: the current name of each person, so old rows written as "Owner" show who it was.
export function AuditList({ rows, names }: { rows: AuditRow[]; names?: Map<string, string> }) {
  if (rows.length === 0) return <p className="ad-none">Nothing yet. Changes made in the admin panel show up here.</p>;
  return (
    <ol className="ad-log">
      {rows.map((r) => {
        const more = extra(r.details);
        return (
          <li key={r.id}>
            <i data-tone={/\.(delete|suspend|cancel|member_remove|remove_admin)$/.test(r.action) ? "bad" : undefined} aria-hidden="true" />
            <div>
              <p><b>{(r.actor_id && names?.get(r.actor_id)) || r.actor_label || "Someone"}</b> {WORDS[r.action] ?? fallback(r.action)} <b>{r.target_label}</b></p>
              {more && <small>{more}</small>}
            </div>
            <time dateTime={r.at} title={fmtDateTime(r.at)}>{fmtAgo(r.at)}</time>
          </li>
        );
      })}
    </ol>
  );
}
