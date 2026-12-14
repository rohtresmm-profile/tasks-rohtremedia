// Shows an invite code or temporary password exactly where the admin needs it,
// for five minutes after it was made (see showOnce in src/lib/admin-tools.ts).
import { readSecret } from "@/lib/admin-tools";
import { CopySecret } from "./copy-secret";

export async function SecretBox() {
  const s = await readSecret();
  if (!s) return null;
  const isInvite = s.kind === "invite";
  return (
    <div className="secret" role="status">
      <p className="secret-title">{isInvite ? "Invite code" : "Temporary password"} for <b>{s.who}</b> ({s.email})</p>
      <div className="secret-value">
        <code>{s.value}</code>
        <CopySecret value={s.value} what={isInvite ? "code" : "password"} />
      </div>
      <p className="secret-note">
        {isInvite
          ? "Send it privately. They open /signup, enter their email, this code and a new password. It works once and runs out after 7 days."
          : "Send it privately. They sign in with it, then set their own password on the Account page."}{" "}
        This box disappears in a few minutes and the {isInvite ? "code" : "password"} is not stored anywhere readable.
      </p>
    </div>
  );
}
