// Dubbing with ElevenLabs (Phase 9, 2026-12-25): start a dub from a video
// link, check it, and fetch the finished audio. The key comes from Admin >
// Integrations (or the server setting). Used by the board Dubbing page.
// API: POST /v1/dubbing (multipart: source_url, source_lang, target_lang,
// num_speakers, name, watermark), GET /v1/dubbing/{id} (status: dubbing,
// dubbed, failed), GET /v1/dubbing/{id}/audio/{lang} (the dubbed audio).
import "server-only";
import { integrationKey } from "@/lib/integrations";

const API = "https://api.elevenlabs.io";

/** Languages offered on the Dubbing page (ElevenLabs codes). */
export const DUB_LANGS = [
  ["hi", "Hindi"], ["es", "Spanish"], ["pt", "Portuguese"], ["ar", "Arabic"], ["id", "Indonesian"], ["fr", "French"],
  ["de", "German"], ["it", "Italian"], ["ja", "Japanese"], ["ko", "Korean"], ["ru", "Russian"], ["tr", "Turkish"],
  ["ta", "Tamil"], ["bn", "Bengali"], ["ur", "Urdu"], ["fil", "Filipino"], ["pl", "Polish"], ["nl", "Dutch"],
] as const;
export const isDubLang = (v: unknown): v is string => DUB_LANGS.some(([c]) => c === v);

async function explain(r: Response): Promise<string> {
  const text = await r.text();
  let msg = text.slice(0, 300);
  try {
    const d = (JSON.parse(text) as { detail?: unknown }).detail;
    msg = typeof d === "string" ? d : Array.isArray(d) ? d.map((x) => (x as { msg?: string }).msg ?? "").join(" ")
      : d && typeof d === "object" ? String((d as { message?: string }).message ?? JSON.stringify(d)) : msg;
  } catch { /* not JSON */ }
  if (r.status === 401) return "ElevenLabs refused the key. In Admin > Integrations, use a key with Dubbing: Write.";
  return `ElevenLabs answered ${r.status}: ${msg}`.slice(0, 480);
}

export async function dubKey(): Promise<string> {
  return integrationKey("elevenlabs");
}

/** Start one dub. Free plans may only dub with ElevenLabs' watermark: then it retries with it. */
export async function startDub(key: string, url: string, lang: string, name: string): Promise<{ ok: true; id: string; watermark: boolean } | { ok: false; error: string }> {
  const form = new FormData();
  form.set("source_url", url);
  form.set("source_lang", "en");
  form.set("target_lang", lang);
  form.set("num_speakers", "0");
  form.set("name", name.slice(0, 120));
  try {
    const send = () => fetch(`${API}/v1/dubbing`, { method: "POST", headers: { "xi-api-key": key }, body: form, cache: "no-store", signal: AbortSignal.timeout(60_000) });
    let r = await send();
    let watermark = false;
    if (r.status === 400 && /watermark/i.test(await r.clone().text())) { form.set("watermark", "true"); watermark = true; r = await send(); }
    if (!r.ok) return { ok: false, error: await explain(r) };
    const b = (await r.json()) as { dubbing_id?: string };
    if (!b.dubbing_id) return { ok: false, error: "ElevenLabs did not return a dubbing id." };
    return { ok: true, id: b.dubbing_id, watermark };
  } catch {
    return { ok: false, error: "ElevenLabs did not answer within a minute. Try again." };
  }
}

export async function dubStatus(key: string, id: string): Promise<{ status: string; error: string | null; duration: number | null } | null> {
  try {
    const r = await fetch(`${API}/v1/dubbing/${id}`, { headers: { "xi-api-key": key }, cache: "no-store", signal: AbortSignal.timeout(15_000) });
    if (r.status === 404) return { status: "failed", error: "ElevenLabs no longer has this dub.", duration: null };
    if (!r.ok) return null;
    const b = (await r.json()) as { status?: string; error?: string | null; media_metadata?: { duration?: number } | null };
    return { status: b.status ?? "dubbing", error: b.error ?? null, duration: b.media_metadata?.duration ?? null };
  } catch { return null; }
}

export async function dubAudio(key: string, id: string, lang: string): Promise<{ data: Uint8Array<ArrayBuffer>; type: string } | null> {
  try {
    const r = await fetch(`${API}/v1/dubbing/${id}/audio/${lang}`, { headers: { "xi-api-key": key }, cache: "no-store", signal: AbortSignal.timeout(120_000) });
    if (!r.ok) return null;
    const data = new Uint8Array(await r.arrayBuffer());
    return data.length ? { data, type: r.headers.get("content-type")?.split(";")[0] || "audio/mpeg" } : null;
  } catch { return null; }
}
