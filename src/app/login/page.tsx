import { SUPABASE_CONFIGURED, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { signIn } from "./actions";

export const metadata = { title: "Sign in" };

type Search = Promise<Record<string, string | string[] | undefined>>;

// Connection line under the form (moved here from the phase-1 status page).
// UNVERIFIED: /auth/v1/health is not in Supabase's public docs; observed
// 2026-11-28 to answer 401 without a key and 200 with a valid one.
async function connection(): Promise<{ ok: boolean; text: string }> {
  if (!SUPABASE_CONFIGURED) return { ok: false, text: "Not configured: fill in .env.local (docs/setup.md)." };
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/health`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
      cache: "no-store",
    });
    if (res.ok) return { ok: true, text: "Connected to Supabase." };
    return { ok: false, text: `Supabase answered HTTP ${res.status}: check the key in .env.local.` };
  } catch {
    return { ok: false, text: "Could not reach Supabase." };
  }
}

export default async function LoginPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : "";
  const next = typeof sp.next === "string" ? sp.next : "";
  const conn = await connection();

  return (
    <main className="narrow">
      <h1>RohTre Tasks</h1>
      <p className="muted">Sign in with the login the owner gave you. There is no public sign-up.</p>
      <form action={signIn} className="stack">
        <input type="hidden" name="next" value={next} />
        <label>
          Email
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          Password
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        {error && <p className="bad" role="alert">{error}</p>}
        <button type="submit">Sign in</button>
      </form>
      <p className={`mono ${conn.ok ? "ok" : "bad"}`}>{conn.text}</p>
    </main>
  );
}
