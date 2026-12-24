"use server";

// Admin → Integrations: save, test and remove third-party API keys
// (2026-12-24). Admins only; every change goes to the admin audit log.
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/admin-tools";
import { requireAdmin } from "@/lib/auth";
import { clearIntegrationCache, integrationKey, integrationOption, type Provider } from "@/lib/integrations";
import { supabaseServer } from "@/lib/supabase/server";

type Result = { ok: true; note?: string } | { ok: false; error: string };
const PROVIDERS: Provider[] = ["openai", "elevenlabs", "youtube", "resend"];
const NAME: Record<Provider, string> = { openai: "OpenAI", elevenlabs: "ElevenLabs", youtube: "YouTube Data API", resend: "Resend email" };
const isProvider = (v: unknown): v is Provider => PROVIDERS.includes(v as Provider);

function say(e: { code?: string; message?: string } | null, fallback: string) {
  if (e && ["42501", "22023", "P0001"].includes(e.code ?? "")) return e.message ?? fallback;
  return fallback;
}

export async function saveIntegration(provider: string, key: string, options: Record<string, string>): Promise<Result> {
  const me = await requireAdmin();
  if (!isProvider(provider)) return { ok: false, error: "Unknown integration." };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("integration_save", { p_provider: provider, p_key: key.trim(), p_options: options });
  if (error) return { ok: false, error: say(error, "Could not save the key.") };
  clearIntegrationCache();
  await audit(me, key.trim() ? "integration.key" : "integration.options", NAME[provider], { provider });
  revalidatePath("/admin/integrations");
  return { ok: true };
}

export async function removeIntegration(provider: string): Promise<Result> {
  const me = await requireAdmin();
  if (!isProvider(provider)) return { ok: false, error: "Unknown integration." };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("integration_remove", { p_provider: provider });
  if (error) return { ok: false, error: say(error, "Could not remove the key.") };
  clearIntegrationCache();
  await audit(me, "integration.remove", NAME[provider], { provider });
  revalidatePath("/admin/integrations");
  return { ok: true };
}

/** One small call to the service: with the typed key if given, else with the key in use. */
export async function testIntegration(provider: string, typedKey = ""): Promise<Result> {
  await requireAdmin();
  if (!isProvider(provider)) return { ok: false, error: "Unknown integration." };
  const key = typedKey.trim() || (await integrationKey(provider));
  if (!key) return { ok: false, error: "No key to test yet. Paste one first." };
  const t = { cache: "no-store" as const, signal: AbortSignal.timeout(10_000) };
  try {
    if (provider === "openai") {
      const r = await fetch("https://api.openai.com/v1/models", { ...t, headers: { Authorization: `Bearer ${key}` } });
      if (r.ok) {
        const model = (await integrationOption("openai", "model")) || "gpt-5.4-mini";
        const list = ((await r.json()) as { data?: { id: string }[] }).data ?? [];
        return { ok: true, note: list.some((m) => m.id === model) ? `Works. The model ${model} is available.` : `Works. Note: the model ${model} is not in this account's list.` };
      }
      return { ok: false, error: r.status === 401 ? "OpenAI refused this key." : `OpenAI answered ${r.status}.` };
    }
    if (provider === "elevenlabs") {
      const r = await fetch("https://api.elevenlabs.io/v2/voices?page_size=1", { ...t, headers: { "xi-api-key": key } });
      if (r.ok) return { ok: true, note: "Works. Voices can be listed." };
      return { ok: false, error: r.status === 401 ? "ElevenLabs refused this key (or it lacks Voices: read)." : `ElevenLabs answered ${r.status}.` };
    }
    if (provider === "youtube") {
      const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=id&id=dQw4w9WgXcQ&key=${encodeURIComponent(key)}`, t);
      if (r.ok) return { ok: true, note: "Works. Video stats can be read." };
      return { ok: false, error: r.status === 400 || r.status === 403 ? "Google refused this key (check it is restricted to YouTube Data API v3 only, not to websites)." : `YouTube answered ${r.status}.` };
    }
    const r = await fetch("https://api.resend.com/domains", { ...t, headers: { Authorization: `Bearer ${key}` } });
    if (r.ok) return { ok: true, note: "Works." };
    const body = await r.text();
    if (r.status === 401 && /restricted/i.test(body)) return { ok: true, note: "Works (a sending-only key, which is all the digest needs)." };
    return { ok: false, error: r.status === 401 || r.status === 403 ? "Resend refused this key." : `Resend answered ${r.status}.` };
  } catch {
    return { ok: false, error: "The service did not answer within 10 seconds. Try again." };
  }
}

/** The OpenAI text models this key can use (newest first), for the Model dropdown. */
export async function listOpenAIModels(typedKey = ""): Promise<{ ok: true; models: string[] } | { ok: false; error: string }> {
  await requireAdmin();
  const key = typedKey.trim() || (await integrationKey("openai"));
  if (!key) return { ok: false, error: "Add the OpenAI key first." };
  try {
    const r = await fetch("https://api.openai.com/v1/models", { cache: "no-store", signal: AbortSignal.timeout(10_000), headers: { Authorization: `Bearer ${key}` } });
    if (!r.ok) return { ok: false, error: r.status === 401 ? "OpenAI refused this key." : `OpenAI answered ${r.status}.` };
    const data = ((await r.json()) as { data?: { id: string; created?: number }[] }).data ?? [];
    // text models only: GPT and o-series; no audio, image, speech, embedding, moderation or search-only models
    const skip = /(embed|whisper|tts|dall|image|audio|realtime|live|healthcare|moderation|transcribe|search|computer-use|babbage|davinci|instruct)/i;
    const models = data
      .filter((m) => /^(gpt-|o\d|chatgpt-)/i.test(m.id) && !skip.test(m.id))
      .sort((a, b) => (b.created ?? 0) - (a.created ?? 0) || a.id.localeCompare(b.id))
      .map((m) => m.id);
    return { ok: true, models };
  } catch {
    return { ok: false, error: "OpenAI did not answer within 10 seconds." };
  }
}
