// The integrations Rohtrello uses, and how one is loaded for the admin pages.
import "server-only";
import { keySource, envName, envOptionName, type Provider } from "@/lib/integrations";
import { supabaseServer } from "@/lib/supabase/server";
import type { IntegrationInfo } from "./integration-card";

export const INFO: { provider: Provider; name: string; what: string; where: string; options: { name: string; label: string; placeholder: string }[] }[] = [
  {
    provider: "openai", name: "OpenAI", what: "AI writing: A/B titles and description drafts.",
    where: "platform.openai.com → API keys → Create new secret key",
    options: [{ name: "model", label: "Model", placeholder: "gpt-5.4-mini" }],
  },
  {
    provider: "elevenlabs", name: "ElevenLabs", what: "Dubbing on every board, and voice-overs from a card's script (Voice-over Power-Up).",
    where: "elevenlabs.io → Developers → API keys → Create key (Dubbing: Write, Text to Speech: Access, Voices: Read, User: Read)",
    options: [],
  },
  {
    provider: "youtube", name: "YouTube Data API", what: "Views, likes and comments on published cards (YouTube stats Power-Up).",
    where: "console.cloud.google.com → APIs and services → Credentials → API key (restricted to YouTube Data API v3)",
    options: [],
  },
  {
    provider: "resend", name: "Resend email", what: "The daily email digest.",
    where: "resend.com → API Keys → Create (Sending access); the sender must use a verified domain",
    options: [{ name: "from", label: "Sender", placeholder: "Rohtrello <digest@mail.your-domain.com>" }],
  },
];

export const isProvider = (p: string): p is Provider => INFO.some((i) => i.provider === p);

export async function loadIntegrations(): Promise<IntegrationInfo[]> {
  const supabase = await supabaseServer();
  const { data } = await supabase.rpc("integration_list");
  const saved = new Map((data ?? []).map((r) => [r.provider, r]));
  return Promise.all(INFO.map(async (i) => {
    const row = saved.get(i.provider);
    const opts = (row?.options ?? {}) as Record<string, string>;
    return {
      provider: i.provider, name: i.name, what: i.what, where: i.where,
      source: await keySource(i.provider),
      hint: row?.has_key ? row.hint : null,
      envKey: envName(i.provider),
      updatedAt: row?.updated_at ?? null,
      updatedBy: row?.updated_by ?? null,
      options: i.options.map((o) => ({ ...o, value: opts[o.name] ?? "", env: envOptionName(i.provider, o.name) })),
    };
  }));
}
