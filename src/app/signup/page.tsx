import Link from "next/link";
import { PasswordInput } from "@/components/password-input";
import { AuthShell } from "@/components/auth-shell";
import { IconAlert, IconLock } from "@/components/icons";
import { signUp } from "./actions";
import { SubmitButton } from "@/components/ui/submit-button";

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
    <AuthShell foot={<p className="auth-foot">Already have a login? <Link href="/login">Sign in</Link></p>}>
      <span className="step-chip">Invite only</span>
      <h1>Create your login</h1>
      <p className="auth-sub">Enter the email the owner invited and the code they sent you.</p>

      <form action={signUp} className="form">
        <label className="field">
          <span>Email</span>
          <input name="email" type="email" autoComplete="username" defaultValue={email} required autoFocus={!email} />
        </label>
        <label className="field">
          <span>Invite code</span>
          <input name="code" required autoComplete="one-time-code" placeholder="ABCD-EFGH-JKMN" className="code-input" maxLength={20} autoFocus={Boolean(email)} />
        </label>
        <label className="field">
          <span>Your name</span>
          <input name="name" maxLength={80} autoComplete="name" required placeholder="Shown on cards and boards" />
        </label>
        <div className="form-grid">
          <label className="field">
            <span>Password</span>
            <PasswordInput name="password" autoComplete="new-password" minLength={12} required />
          </label>
          <label className="field">
            <span>Repeat it</span>
            <PasswordInput name="repeat" autoComplete="new-password" minLength={12} required />
          </label>
        </div>
        <p className="field-hint">At least 12 characters. The code works once and runs out after 7 days.</p>
        {error && (
          <p className="field-error" role="alert"><IconAlert size={16} /> {error}</p>
        )}
        <SubmitButton className="btn btn-primary btn-block">Create login</SubmitButton>
      </form>
      <p className="auth-note"><IconLock size={14} /> No code? Ask an admin to invite you from the admin panel.</p>
    </AuthShell>
  );
}
