import { AuthBox } from "@/components/auth-shell";
import { GoogleSignIn } from "@/components/google-sign-in";
import { IconAlert, IconLock } from "@/components/icons";
import { SUPABASE_CONFIGURED, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { signIn } from "./actions";
import { Button } from "@/components/ui/core/button";
import { PasswordField } from "@/components/ui/core/password-field";
import { Submit } from "@/components/ui/core/submit";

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
    <AuthBox title="Sign in to your boards" text="Use the login the owner made for you."
      foot={<p className="pb-foot" role="status"><i data-ok={conn.ok || undefined} aria-hidden="true" /> {conn.text}</p>}>
      <GoogleSignIn next={next} />
      <div className="pb-or"><span>or</span></div>

      <form action={signIn} className="pb-form">
        <input type="hidden" name="next" value={next} />
        <label className="ui-field">
          <span>Email</span>
          <input className="ui-input" name="email" type="email" autoComplete="username" placeholder="you@example.com" required autoFocus />
        </label>
        <label className="ui-field">
          <span>Password</span>
          <PasswordField name="password" autoComplete="current-password" required />
        </label>
        {error && <p className="ui-error" role="alert"><IconAlert size={16} /> {error}</p>}
        <Submit full>Sign in</Submit>
      </form>

      <Button href="/signup" full>I have an invite code</Button>
      <p className="pb-note"><IconLock size={14} /> Invite only. There is no public sign-up. Forgot your password? Ask the owner.</p>
    </AuthBox>
  );
}
