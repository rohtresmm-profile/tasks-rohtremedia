import "server-only";

// Third-party API keys (2026-12-24). Admin → Integrations saves them
// encrypted in Supabase Vault; the server settings (.env / Vercel) are the
// fallback. Read through here so a key changed in the admin panel is used
// within a minute, with no redeploy.
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Provider = "openai" | "elevenlabs" | "youtube" | "resend";

/** The server setting each value falls back to. */
const ENV: Record<Provider, { key: string; options: Record<string, string> }> = {
  openai: { key: "OPENAI_API_KEY", options: { model: "OPENAI_MODEL" } },
  elevenlabs: { key: "ELEVENLABS_API_KEY", options: {} },
  youtube: { key: "YOUTUBE_API_KEY", options: {} },
  resend: { key: "RESEND_API_KEY", options: { from: "DIGEST_FROM" } },
};

type Row = { secret: string; options: Record<string, string> };
let cache: { at: number; rows: Map<string, Row> } | null = null;
const TTL = 60_000;

async function rows(): Promise<Map<string, Row>> {
  if (cache && Date.now() - cache.at < TTL) return cache.rows;
  const map = new Map<string, Row>();
  try {
    const { data, error } = await supabaseAdmin().rpc("integration_secrets");
    if (!error) {
      for (const r of data ?? []) {
        map.set(r.provider, { secret: (r.secret ?? "").trim(), options: (r.options ?? {}) as Record<string, string> });
      }
    }
  } catch {
    // database not reachable or not configured: the server settings still work
  }
  cache = { at: Date.now(), rows: map };
  return map;
}

/** Forget the cached keys (after an admin changes one). */
export function clearIntegrationCache() {
  cache = null;
}

/** The API key: the admin panel's first, else the server setting, else "". */
export async function integrationKey(p: Provider): Promise<string> {
  const saved = (await rows()).get(p)?.secret;
  return saved || (process.env[ENV[p].key] ?? "").trim();
}

/** An option (OpenAI model, email sender): the admin panel's first, else the server setting. */
export async function integrationOption(p: Provider, name: string): Promise<string> {
  const saved = (await rows()).get(p)?.options?.[name];
  const env = ENV[p].options[name];
  return (saved || (env ? process.env[env] ?? "" : "")).trim();
}

/** Where the key comes from, for the admin page. */
export async function keySource(p: Provider): Promise<"panel" | "server" | "none"> {
  if ((await rows()).get(p)?.secret) return "panel";
  return (process.env[ENV[p].key] ?? "").trim() ? "server" : "none";
}

export const envName = (p: Provider) => ENV[p].key;
export const envOptionName = (p: Provider, name: string) => ENV[p].options[name] ?? "";
