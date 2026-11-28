import { LogoMark } from "@/components/brand";
import { IconAlert, IconLock } from "@/components/icons";
import { SUPABASE_CONFIGURED, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { signIn } from "./actions";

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
    <div className="auth">
      <section className="auth-brand" aria-hidden="true">
        <div className="auth-brand-top">
          <LogoMark size={36} />
          <span>RohTre <b>Tasks</b></span>
        </div>
        <div className="auth-brand-copy">
          <p className="auth-kicker">RohTre Media · Production</p>
          <h2>Every video, from script to published, on one board.</h2>
          <ul>
            <li>Titles, thumbnails, script, audio and the final render, each in its own place</li>
            <li>Links checked the moment they are pasted</li>
            <li>Finished cards clean themselves up after 15 days</li>
          </ul>
        </div>
        <div className="auth-slate">
          <div className="auth-slate-bar" />
          <div className="auth-slate-rows">
            <span><em>BOARD</em> TFT</span>
            <span><em>CARD</em> 042</span>
            <span><em>STATUS</em> READY</span>
          </div>
        </div>
      </section>

      <section className="auth-form-side">
        <div className="auth-card">
          <div className="auth-card-logo"><LogoMark size={40} /></div>
          <h1>Sign in</h1>
          <p className="auth-sub">Use the login your owner created for you.</p>

          <form action={signIn} className="form">
            <input type="hidden" name="next" value={next} />
            <label className="field">
              <span>Email</span>
              <input name="email" type="email" autoComplete="username" required autoFocus />
            </label>
            <label className="field">
              <span>Password</span>
              <input name="password" type="password" autoComplete="current-password" required />
            </label>
            {error && (
              <p className="field-error" role="alert"><IconAlert size={16} /> {error}</p>
            )}
            <button type="submit" className="btn btn-primary btn-block">Sign in</button>
          </form>

          <p className="auth-note"><IconLock size={14} /> Invite only. There is no public sign-up.</p>
        </div>
        <p className={`status-dot ${conn.ok ? "is-ok" : "is-bad"}`}>{conn.text}</p>
      </section>
    </div>
  );
}
