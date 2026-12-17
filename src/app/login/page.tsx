import Link from "next/link";
import { PasswordInput } from "@/components/password-input";
import { AuthShell } from "@/components/auth-shell";
import { IconAlert, IconLock } from "@/components/icons";
import { SUPABASE_CONFIGURED, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { signIn } from "./actions";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata = { title: "Sign in" };

type Search = Promise<Record<string, string | string[] | undefined>>;

// Connection line under the form.
// UNVERIFIED: /auth/v1/health is not in Supabase's public docs; observed
// 2026-11-28 to answer 401 without a key and 200 with a valid one.
async function connection(): Promise<{ ok: boolean; text: string }> {
  if (!SUPABASE_CONFIGURED) return { ok: false, text: "Not configured: fill in .env.local" };
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/health`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
      cache: "no-store",
    });
    if (res.ok) return { ok: true, text: "All systems normal" };
    return { ok: false, text: `Service answered ${res.status}` };
  } catch {
    return { ok: false, text: "Service unreachable" };
  }
}

export default async function LoginPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : "";
  const next = typeof sp.next === "string" ? sp.next : "";
  const conn = await connection();

  return (
    <AuthShell foot={<p className={`status-dot ${conn.ok ? "is-ok" : "is-bad"}`}>{conn.text}</p>}>
      <h1>Sign in to your boards</h1>
      <p className="auth-sub">Use the login the owner made for you.</p>

      <form action={signIn} className="form">
        <input type="hidden" name="next" value={next} />
        <label className="field">
          <span>Email</span>
          <input name="email" type="email" autoComplete="username" placeholder="you@example.com" required autoFocus />
        </label>
        <label className="field">
          <span>Password</span>
          <PasswordInput name="password" autoComplete="current-password" required />
        </label>
        {error && (
          <p className="field-error" role="alert"><IconAlert size={16} /> {error}</p>
        )}
        <SubmitButton className="btn btn-primary btn-block">Sign in</SubmitButton>
      </form>

      <div className="auth-split"><span>or</span></div>
      <Link href="/signup" className="btn btn-outline btn-block">I have an invite code</Link>
      <p className="auth-note"><IconLock size={14} /> Invite only. There is no public sign-up. Forgot your password? Ask the owner.</p>
    </AuthShell>
  );
}
