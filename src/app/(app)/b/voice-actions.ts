"use server";

// Voice-over Power-Up (2026-12-24): make the card's voice-over from its script
// with ElevenLabs and save it in the card's voice-over slot (Cloudflare R2).
// Needs: the board's Voice-over Power-Up on, AI access for the person (it
// costs money per character), edit rights on the card, ELEVENLABS_API_KEY.
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import { creditsLeft, elevenReady, isVoiceModel, listVoices, synthesize, VOICE_MODELS, type Voice, type VoiceModel } from "@/lib/elevenlabs";
import { r2Ready, signR2 } from "@/lib/r2";
import { supabaseServer } from "@/lib/supabase/server";

type Fail = { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const VOICE_ID = /^[A-Za-z0-9]{8,40}$/;
const MAX_CHARS = 60_000;
const NOT_READY = "Voice-overs are not connected yet: add ELEVENLABS_API_KEY to the server settings (docs/setup.md, section 9).";

export type VoiceSetup = {
  ready: boolean;
  voices: Voice[];
  models: { id: VoiceModel; name: string; note: string }[];
  defaults: { voiceId: string; voiceName: string; modelId: VoiceModel } | null;
  credits: { used: number; limit: number } | null;
};

async function boardDefaults(boardId: string) {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("board_powerups").select("enabled, settings").eq("board_id", boardId).eq("kind", "voice").maybeSingle();
  const s = (data?.settings ?? {}) as { voice_id?: string; voice_name?: string; model_id?: string };
  return {
    on: Boolean(data?.enabled),
    defaults: s.voice_id && isVoiceModel(s.model_id) ? { voiceId: s.voice_id, voiceName: s.voice_name ?? "", modelId: s.model_id } : null,
  };
}

/** Voices, models, the board's default and the credits left, for the Power-Up and the card popup. */
export async function loadVoiceSetup(boardId: string): Promise<{ ok: true; setup: VoiceSetup } | Fail> {
  await requireMe();
  if (!isId(boardId)) return { ok: false, error: "That board no longer exists." };
  const { defaults } = await boardDefaults(boardId);
  const models = VOICE_MODELS.map(({ id, name, note }) => ({ id, name, note }));
  if (!elevenReady()) return { ok: true, setup: { ready: false, voices: [], models, defaults, credits: null } };
  try {
    const [voices, credits] = await Promise.all([listVoices(), creditsLeft()]);
    return { ok: true, setup: { ready: true, voices, models, defaults, credits } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not reach ElevenLabs." };
  }
}

/** Makes the voice-over from the card's script and adds it to the voice-over slot. */
export async function generateVoiceover(cardId: string, voiceId: string, voiceName: string, model: string): Promise<{ ok: true; fileName: string } | Fail> {
  const me = await requireMe();
  if (!isId(cardId) || !VOICE_ID.test(voiceId) || !isVoiceModel(model)) return { ok: false, error: "Pick a voice and a model." };
  if (!me.aiAccess) return { ok: false, error: "AI features are not switched on for you. Ask an admin (Admin > People > Feature access)." };
  if (!elevenReady()) return { ok: false, error: NOT_READY };
  if (!r2Ready()) return { ok: false, error: "File storage is not connected yet." };
  const supabase = await supabaseServer();
  const { data: card } = await supabase.from("cards").select("id, board_id, script, archived_at, boards(code)").eq("id", cardId).maybeSingle();
  if (!card || card.archived_at) return { ok: false, error: "That card no longer exists." };
  let can = me.isOwner;
  if (!can) {
    const { data: m } = await supabase.from("board_members").select("role").eq("board_id", card.board_id).eq("user_id", me.id).maybeSingle();
    can = m?.role === "manager" || m?.role === "editor";
  }
  if (!can) return { ok: false, error: "You cannot add files to this card." };
  const { on } = await boardDefaults(card.board_id);
  if (!on) return { ok: false, error: "Switch on the Voice-over Power-Up for this board first." };
  const script = (card.script ?? "").trim();
  if (!script) return { ok: false, error: "This card has no script yet. Add the script first." };
  if (script.length > MAX_CHARS) return { ok: false, error: `The script is too long for one voice-over (${script.length.toLocaleString("en-IN")} characters; up to ${MAX_CHARS.toLocaleString("en-IN")}).` };

  let audio: Buffer;
  try {
    audio = await synthesize(script, voiceId, model);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "ElevenLabs could not make the voice-over." };
  }
  if (audio.length === 0) return { ok: false, error: "ElevenLabs sent back an empty file. Try again." };
  if (audio.length > 30 * 1024 * 1024) return { ok: false, error: "The voice-over is over 30 MB. Split the script into shorter parts." };

  const key = `boards/${card.board_id}/cards/${cardId}/audio/${randomUUID().replace(/-/g, "")}.mp3`;
  const put = await fetch(signR2("PUT", key, { expires: 900, contentType: "audio/mpeg" }), {
    method: "PUT", headers: { "Content-Type": "audio/mpeg" }, body: new Uint8Array(audio),
  });
  if (!put.ok) return { ok: false, error: "Could not store the voice-over file. Try again." };

  const name = (voiceName || "ElevenLabs").replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 60) || "ElevenLabs";
  const fileName = `Voice-over - ${name}.mp3`;
  const seconds = Math.round(((audio.length * 8) / 128_000) * 100) / 100; // 128 kbps
  const { error } = await supabase.from("attachments").insert({
    card_id: cardId, slot: "audio", storage_key: key, file_name: fileName, mime: "audio/mpeg", bytes: audio.length,
    duration_s: seconds > 0 && seconds < 999999 ? seconds : null, uploaded_by: me.id,
  });
  if (error) return { ok: false, error: "Could not save the voice-over on the card." };
  await supabase.from("activity").insert({
    board_id: card.board_id, card_id: cardId, actor_id: me.id, action: "card.voiceover",
    data: { voice: name, chars: script.length, model },
  });
  const code = (card.boards as { code: string } | null)?.code;
  if (code) revalidatePath(`/b/${code}`);
  return { ok: true, fileName };
}
