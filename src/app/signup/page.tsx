import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { IconAlert, IconLock } from "@/components/icons";
import { signUp } from "./actions";
import { PasswordField } from "@/components/ui/core/password-field";
import { Submit } from "@/components/ui/core/submit";

export const metadata = { title: "Create your login" };
type Search = Promise<Record<string, string | string[] | undefined>>;

// Sign-up for invited people only: the owner gives each person a one-time
// code (Admin panel → Invites). Without a matching code no login
// is created, and the database refuses any email that was not invited.
export default async function SignupPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : "";
  const email = typeof sp.email === "string" ? sp.email : "";

  return (
    <AuthShell foot={<p className="pb-foot">Already have a login? <Link href="/login">Sign in</Link></p>}>
      <header className="pb-auth-head">
        <span className="ui-tag" data-tone="brand">Invite only</span>
        <h1>Create your login</h1>
        <p>Enter the email the owner invited and the code they sent you.</p>
      </header>

      <form action={signUp} className="pb-form">
        <label className="ui-field">
          <span>Email</span>
          <input className="ui-input" name="email" type="email" autoComplete="username" defaultValue={email} required autoFocus={!email} />
        </label>
        <label className="ui-field">
          <span>Invite code</span>
          <input className="ui-input pb-code" name="code" required autoComplete="one-time-code" placeholder="ABCD-EFGH-JKMN" maxLength={20} autoFocus={Boolean(email)} />
        </label>
        <label className="ui-field">
          <span>Your name</span>
          <input className="ui-input" name="name" maxLength={80} autoComplete="name" required placeholder="Shown on cards and boards" />
        </label>
        <div className="pb-pair">
          <label className="ui-field">
            <span>Password</span>
            <PasswordField name="password" autoComplete="new-password" minLength={12} required />
          </label>
          <label className="ui-field">
            <span>Repeat it</span>
            <PasswordField name="repeat" autoComplete="new-password" minLength={12} required />
          </label>
        </div>
        <p className="ui-help">At least 12 characters. The code works once and runs out after 7 days.</p>
        {error && <p className="ui-error" role="alert"><IconAlert size={16} /> {error}</p>}
        <Submit size="xl" full>Create login</Submit>
      </form>
      <p className="pb-note"><IconLock size={14} /> No code? Ask an admin to invite you from the admin panel.</p>
    </AuthShell>
  );
}
