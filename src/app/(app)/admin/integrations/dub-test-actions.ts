"use server";

// Admin → Integrations → Dubbing test (Phase 9 test, 2026-12-24).
// Starts an ElevenLabs dub of the first N seconds of a video link, checks its
// progress, and reports credits used. Admins only. The dubbed audio is played
// through /api/admin/dub-test/... (the key never reaches the browser) and is
// not stored anywhere.
// API: POST /v1/dubbing (multipart: source_url, source_lang, target_lang,
// start_time, end_time, num_speakers), GET /v1/dubbing/{id} (status, error).
import { requireAdmin } from "@/lib/auth";
import { integrationKey } from "@/lib/integrations";

const API = "https://api.elevenlabs.io";
type Fail = { ok: false; error: string };

async function credits(key: string): Promise<number | null> {
  try {
    const r = await fetch(`${API}/v1/user/subscription`, { headers: { "xi-api-key": key }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const b = (await r.json()) as { character_count?: number };
    return typeof b.character_count === "number" ? b.character_count : null;
  } catch { return null; }
}

async function explain(r: Response): Promise<string> {
  const text = await r.text();
  let msg = text.slice(0, 300);
  try {
    const d = (JSON.parse(text) as { detail?: unknown }).detail;
    msg = typeof d === "string" ? d : Array.isArray(d) ? d.map((x) => (x as { msg?: string }).msg ?? "").join(" ")
      : d && typeof d === "object" ? String((d as { message?: string }).message ?? JSON.stringify(d)) : msg;
  } catch { /* not JSON */ }
  if (r.status === 401) return `ElevenLabs refused the key (${msg}). The key needs Dubbing: Write.`;
  return `ElevenLabs answered ${r.status}: ${msg}`;
}

export async function startDubTest(url: string, lang: string, seconds: number): Promise<{ ok: true; id: string; expected: number; creditsBefore: number | null; watermark: boolean } | Fail> {
  await requireAdmin();
  const key = await integrationKey("elevenlabs");
  if (!key) return { ok: false, error: "Save the ElevenLabs key above first." };
  const link = url.trim();
  if (!/^https:\/\/\S+$/.test(link)) return { ok: false, error: "Paste a full link that starts with https://." };
  if (!/^[a-z]{2,3}(-[A-Z]{2})?$/.test(lang)) return { ok: false, error: "Pick a language." };
  const secs = Math.min(Math.max(Math.round(seconds), 10), 300);
  const before = await credits(key);
  const form = new FormData();
  form.set("source_url", link);
  form.set("source_lang", "en");
  form.set("target_lang", lang);
  form.set("start_time", "0");
  form.set("end_time", String(secs));
  form.set("num_speakers", "0");
  form.set("name", `Rohtrello test ${lang} ${new Date().toISOString().slice(0, 16)}`);
  try {
    const send = () => fetch(`${API}/v1/dubbing`, { method: "POST", headers: { "xi-api-key": key }, body: form, cache: "no-store", signal: AbortSignal.timeout(60_000) });
    let r = await send();
    // Free plans may only dub with ElevenLabs' watermark: try again with it.
    let watermark = false;
    if (r.status === 400) {
      const why = await r.clone().text();
      if (/watermark/i.test(why)) { form.set("watermark", "true"); watermark = true; r = await send(); }
    }
    if (!r.ok) return { ok: false, error: await explain(r) };
    const b = (await r.json()) as { dubbing_id?: string; expected_duration_sec?: number };
    if (!b.dubbing_id) return { ok: false, error: "ElevenLabs did not return a dubbing id." };
    return { ok: true, id: b.dubbing_id, expected: b.expected_duration_sec ?? 0, creditsBefore: before, watermark };
  } catch {
    return { ok: false, error: "ElevenLabs did not answer within a minute. Try again." };
  }
}

export async function checkDubTest(id: string, creditsBefore: number | null): Promise<{ ok: true; status: string; error: string | null; creditsUsed: number | null; duration: number | null } | Fail> {
  await requireAdmin();
  if (!/^[A-Za-z0-9]{6,64}$/.test(id)) return { ok: false, error: "Unknown dub." };
  const key = await integrationKey("elevenlabs");
  if (!key) return { ok: false, error: "The ElevenLabs key is gone." };
  try {
    const r = await fetch(`${API}/v1/dubbing/${id}`, { headers: { "xi-api-key": key }, cache: "no-store", signal: AbortSignal.timeout(15_000) });
    if (!r.ok) return { ok: false, error: await explain(r) };
    const b = (await r.json()) as { status?: string; error?: string | null; media_metadata?: { duration?: number } | null };
    const status = b.status ?? "unknown";
    const now = status === "dubbed" || status === "failed" ? await credits(key) : null;
    return { ok: true, status, error: b.error ?? null, duration: b.media_metadata?.duration ?? null,
      creditsUsed: now !== null && creditsBefore !== null ? now - creditsBefore : null };
  } catch {
    return { ok: false, error: "ElevenLabs did not answer. It will be checked again." };
  }
}
