import "server-only";

// Supabase client with the SECRET key: bypasses row-level security.
// Used ONLY by owner-checked server actions (creating logins). Never import
// this from a Client Component; "server-only" makes that a build error.
// The secret key lives in .env.local / the host's server env as
// SUPABASE_SECRET_KEY, never in a NEXT_PUBLIC_* variable.
// UNVERIFIED: that the new sb_secret_ keys work with supabase-js admin calls
// exactly like the legacy service_role key (checked during the phase-2 test).
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import { SUPABASE_URL } from "./env";

export function supabaseAdmin() {
  const key = process.env.SUPABASE_SECRET_KEY ?? "";
  if (!SUPABASE_URL || !key) throw new Error("SUPABASE_SECRET_KEY is not set (see docs/setup.md, step 5).");
  return createClient<Database>(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
