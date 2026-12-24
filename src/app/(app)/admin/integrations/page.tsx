// Admin → Integrations (2026-12-24): the third-party API keys Rohtrello uses.
// Change them here any time (no redeploy); the server settings are the
// fallback. Keys are kept encrypted (Supabase Vault) and never shown again.
import { keySource, envName, envOptionName, type Provider } from "@/lib/integrations";
import { supabaseServer } from "@/lib/supabase/server";
import { IntegrationCard, type IntegrationInfo } from "./integration-card";
import { DubTest } from "./dub-test";

export const metadata = { title: "Integrations · Admin" };

const INFO: { provider: Provider; name: string; what: string; where: string; options: { name: string; label: string; placeholder: string }[] }[] = [
  {
    provider: "openai", name: "OpenAI", what: "AI writing: A/B titles and description drafts.",
    where: "platform.openai.com → API keys → Create new secret key",
    options: [{ name: "model", label: "Model", placeholder: "gpt-5.4-mini" }],
  },
  {
    provider: "elevenlabs", name: "ElevenLabs", what: "Voice-overs from a card's script (Voice-over Power-Up).",
    where: "elevenlabs.io → Developers → API keys → Create key (Text to Speech, Voices: read, User: read)",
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

export default async function IntegrationsPage() {
  const supabase = await supabaseServer();
  const { data } = await supabase.rpc("integration_list");
  const saved = new Map((data ?? []).map((r) => [r.provider, r]));
  const cards: IntegrationInfo[] = await Promise.all(INFO.map(async (i) => {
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
  return (
    <section className="ig">
      <header className="panel-head ig-head">
        <h2>Integrations</h2>
        <p>API keys of the services Rohtrello uses. Paste a new key any time (for example the company account after go-live); it is used within a minute, no redeploy. Keys are stored encrypted and never shown again. If a key is not set here, the server setting is used.</p>
      </header>
      <div className="ig-list">
        {cards.map((c) => <IntegrationCard key={c.provider} info={c} />)}
      </div>
      <h3 className="ig-sub">Tests</h3>
      <DubTest ready={cards.find((c) => c.provider === "elevenlabs")?.source !== "none"} />
    </section>
  );
}
