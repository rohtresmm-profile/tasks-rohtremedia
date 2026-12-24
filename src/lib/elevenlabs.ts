import "server-only";
import { integrationKey } from "@/lib/integrations";

// Voice-over Power-Up (2026-12-24): text to speech with ElevenLabs.
// Server only: the key (ELEVENLABS_API_KEY) never reaches the browser.
//   POST /v1/text-to-speech/{voice_id}?output_format=mp3_44100_128
//        header xi-api-key, body { text, model_id, previous_text, next_text }
//        answers with the MP3 bytes.
//   GET  /v2/voices?page_size=100 (voices of the account, incl. premade).
// A long script is split at paragraph (then sentence) breaks to stay under the
// model's limit per request; each part gets the text around it so the voice
// flows on, and the MP3 parts are joined (same format, so they play as one).
const API = "https://api.elevenlabs.io";

export type VoiceModel = "eleven_multilingual_v2" | "eleven_v3" | "eleven_flash_v2_5" | "eleven_v4";
export const VOICE_MODELS: { id: VoiceModel; name: string; note: string; limit: number }[] = [
  { id: "eleven_multilingual_v2", name: "Multilingual v2", note: "Natural and steady, 29 languages. Best for long voice-overs.", limit: 10_000 },
  { id: "eleven_v3", name: "Eleven v3", note: "Most expressive, 70+ languages.", limit: 5_000 },
  { id: "eleven_flash_v2_5", name: "Flash v2.5", note: "Fast and cheaper (half the credits), a little less rich.", limit: 40_000 },
  { id: "eleven_v4", name: "Eleven v4", note: "Newest model, 90+ languages.", limit: 100_000 },
];
export const isVoiceModel = (v: unknown): v is VoiceModel => VOICE_MODELS.some((m) => m.id === v);

// Key: Admin > Integrations first, else ELEVENLABS_API_KEY.
export const elevenReady = async () => Boolean(await integrationKey("elevenlabs"));
const key = () => integrationKey("elevenlabs");

export type Voice = { id: string; name: string; category: string; accent: string; gender: string; preview: string | null };

let voiceCache: { at: number; voices: Voice[] } | null = null;

/** The account's voices (cached 10 minutes). */
export async function listVoices(): Promise<Voice[]> {
  if (voiceCache && Date.now() - voiceCache.at < 10 * 60_000) return voiceCache.voices;
  const out: Voice[] = [];
  let token: string | null = null;
  for (let page = 0; page < 5; page++) {
    const url = `${API}/v2/voices?page_size=100&sort=name&sort_direction=asc${token ? `&next_page_token=${encodeURIComponent(token)}` : ""}`;
    const res = await fetch(url, { headers: { "xi-api-key": await key() }, cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(await explain(res));
    const body = (await res.json()) as {
      voices?: { voice_id: string; name?: string; category?: string; labels?: Record<string, string>; preview_url?: string | null }[];
      has_more?: boolean; next_page_token?: string | null;
    };
    for (const v of body.voices ?? []) {
      out.push({
        id: v.voice_id, name: v.name ?? "Voice", category: v.category ?? "",
        accent: v.labels?.accent ?? "", gender: v.labels?.gender ?? "", preview: v.preview_url ?? null,
      });
    }
    if (!body.has_more || !body.next_page_token) break;
    token = body.next_page_token;
  }
  voiceCache = { at: Date.now(), voices: out };
  return out;
}

/** Credits used and left this month, when the account allows reading it (else null). */
export async function creditsLeft(): Promise<{ used: number; limit: number } | null> {
  try {
    const res = await fetch(`${API}/v1/user/subscription`, { headers: { "xi-api-key": await key() }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const b = (await res.json()) as { character_count?: number; character_limit?: number };
    return typeof b.character_count === "number" && typeof b.character_limit === "number" ? { used: b.character_count, limit: b.character_limit } : null;
  } catch {
    return null;
  }
}

async function explain(res: Response): Promise<string> {
  let detail = "";
  try {
    const b = (await res.json()) as { detail?: unknown };
    const d = b.detail;
    detail = typeof d === "string" ? d : Array.isArray(d) ? d.map((x) => (x as { msg?: string }).msg ?? "").join(" ")
      : d && typeof d === "object" ? String((d as { message?: string }).message ?? "") : "";
  } catch { /* not JSON */ }
  if (res.status === 401) return "ElevenLabs refused the API key. Check ELEVENLABS_API_KEY.";
  if (res.status === 429) return "ElevenLabs is busy or the plan's limit was reached. Try again in a minute.";
  if (/quota|credit|character/i.test(detail)) return `ElevenLabs: not enough credits left (${detail}).`;
  return detail ? `ElevenLabs: ${detail}` : `ElevenLabs answered ${res.status}.`;
}

/** Splits text into parts of at most `max` characters, at paragraph, then sentence, then word breaks. */
export function splitScript(text: string, max: number): string[] {
  const parts: string[] = [];
  let cur = "";
  const push = () => { if (cur.trim()) parts.push(cur.trim()); cur = ""; };
  const pieces = text.replace(/\r\n/g, "\n").split(/\n{2,}/).flatMap((p) => (p.length <= max ? [p] : p.split(/(?<=[.!?…])\s+/)));
  for (const piece of pieces) {
    if (piece.length > max) {
      push();
      let rest = piece;
      while (rest.length > max) {
        const cut = rest.lastIndexOf(" ", max) > max * 0.6 ? rest.lastIndexOf(" ", max) : max;
        parts.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut);
      }
      cur = rest;
      continue;
    }
    const sep = cur ? "\n\n" : "";
    if (cur.length + sep.length + piece.length > max) push();
    cur += (cur ? "\n\n" : "") + piece;
  }
  push();
  return parts;
}

/** Speaks the whole text; returns one MP3. */
export async function synthesize(text: string, voiceId: string, model: VoiceModel): Promise<Buffer> {
  const limit = VOICE_MODELS.find((m) => m.id === model)!.limit;
  const parts = splitScript(text, Math.floor(limit * 0.9));
  const chunks: Buffer[] = [];
  for (let i = 0; i < parts.length; i++) {
    const body: Record<string, unknown> = { text: parts[i], model_id: model };
    // the text around a part keeps the voice flowing (older models; v3 and v4 do not need it)
    if (model === "eleven_multilingual_v2" || model === "eleven_flash_v2_5") {
      if (i > 0) body.previous_text = parts[i - 1].slice(-1000);
      if (i < parts.length - 1) body.next_text = parts[i + 1].slice(0, 1000);
    }
    const res = await fetch(`${API}/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": await key(), "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(240_000),
    });
    if (!res.ok) throw new Error(await explain(res));
    chunks.push(Buffer.from(await res.arrayBuffer()));
  }
  return Buffer.concat(chunks);
}
