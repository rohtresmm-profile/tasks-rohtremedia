import "server-only";

// Is "Continue with Google" switched on? It is a setting in Supabase
// (Authentication > Sign In / Providers > Google, see docs/setup.md), so the
// buttons start working by themselves within a minute, with no redeploy.
import { SUPABASE_CONFIGURED, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/env";

/** Remembers which page to open after Google sends the person back. */
export const NEXT_COOKIE = "rt-next";

export async function googleReady(): Promise<boolean> {
  if (!SUPABASE_CONFIGURED) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY }, next: { revalidate: 60 } });
    if (!res.ok) return false;
    const s = (await res.json()) as { external?: { google?: boolean } };
    return s.external?.google === true;
  } catch {
    return false;
  }
}
