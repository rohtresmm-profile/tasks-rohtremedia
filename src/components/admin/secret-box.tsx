// Shows an invite code, temporary password, API key or webhook secret exactly
// where the admin needs it, for five minutes after it was made (see showOnce
// in src/lib/admin-tools.ts).
import { readSecret, type Secret } from "@/lib/admin-tools";
import { CopySecret } from "./copy-secret";

const TEXT: Record<Secret["kind"], { title: string; what: string; note: string }> = {
  invite: {
    title: "Invite code", what: "code",
    note: "Send it privately. They open /signup, enter their email, this code and a new password. It works once and runs out after 7 days.",
  },
  password: {
    title: "Temporary password", what: "password",
    note: "Send it privately. They sign in with it, then set their own password on the Account page.",
  },
  apikey: {
    title: "API key", what: "key",
    note: "Paste it into n8n (or your bot) as the header Authorization: Bearer <key>. Anyone with it can act as you through the API, so keep it private; revoke it here if it leaks.",
  },
  webhook: {
    title: "Signing secret", what: "secret",
    note: "Your receiver uses it to check the X-Rohtrello-Signature header: HMAC-SHA256 of \"<timestamp>.<raw body>\". Keep it private.",
  },
};

export async function SecretBox() {
  const s = await readSecret();
  if (!s) return null;
  const t = TEXT[s.kind];
  return (
    <div className="secret" role="status">
      <p className="secret-title">{t.title} for <b>{s.who}</b>{s.email ? ` (${s.email})` : ""}</p>
      <div className="secret-value">
        <code className={s.kind === "apikey" || s.kind === "webhook" ? "secret-long" : undefined}>{s.value}</code>
        <CopySecret value={s.value} what={t.what} />
      </div>
      <p className="secret-note">
        {t.note} This box disappears in a few minutes and the {t.what} is not stored anywhere readable{s.kind === "webhook" ? " in the app" : ""}.
      </p>
    </div>
  );
}
