"use server";

// Board → Dubbing card (Phase 9, 2026-12-25): dub a published English
// YouTube video into other languages with ElevenLabs. One row per language
// (public.dubs). The board asks refreshDubs() every few seconds while a dub
// is running; when ElevenLabs is done, the audio is saved in R2 and kept 15
// days. Needs: edit rights on the board and AI dubbing (Admin > People).
import { requireMe } from "@/lib/auth";
import { DUB_LANGS } from "@/lib/dub-langs";
import { dubAudio, dubKey, dubStatus, isDubLang, startDub } from "@/lib/dubbing";
import { creditsLeft } from "@/lib/elevenlabs";
import { r2Ready, signR2 } from "@/lib/r2";
import { supabaseServer } from "@/lib/supabase/server";

type Fail = { ok: false; error: string };
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v);
const isYouTube = (u: string) => /^https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?|shorts\/|live\/)|youtu\.be\/)\S+$/i.test(u);

export type Dub = {
  id: string; title: string; sourceUrl: string; lang: string; langName: string; status: "dubbing" | "ready" | "failed";
  error: string | null; duration: number | null; bytes: number | null; watermark: boolean; createdAt: string; readyAt: string | null;
  expiresAt: string | null; by: string | null; cardId: string | null;
};
export type DubSetup = {
  dubs: Dub[];
  published: { id: string; code: string; title: string; url: string }[];
  canDub: boolean; why: string; credits: { used: number; limit: number } | null;
};

const langName = (c: string) => DUB_LANGS.find(([v]) => v === c)?.[1] ?? c;

async function access(boardId: string) {
  const me = await requireMe();
  const supabase = await supabaseServer();
  let edit = me.isOwner;
  if (!edit) {
    const { data: m } = await supabase.from("board_members").select("role").eq("board_id", boardId).eq("user_id", me.id).maybeSingle();
    edit = m?.role === "manager" || m?.role === "editor";
  }
  return { me, supabase, edit };
}

export async function loadDubs(boardId: string): Promise<{ ok: true; setup: DubSetup } | Fail> {
  if (!isId(boardId)) return { ok: false, error: "Unknown board." };
  const { me, supabase, edit } = await access(boardId);
  const [{ data: rows, error }, { data: cards }, { data: board }] = await Promise.all([
    supabase.from("dubs").select("id, title, source_url, target_lang, status, error, duration_s, bytes, watermark, created_at, ready_at, expires_at, card_id, profiles(name, email)")
      .eq("board_id", boardId).order("created_at", { ascending: false }).limit(200),
    supabase.from("cards").select("id, number, title_a, title_b, title_c, title_chosen, published_url").eq("board_id", boardId)
      .not("published_url", "is", null).is("archived_at", null).order("number", { ascending: false }).limit(100),
    supabase.from("boards").select("code").eq("id", boardId).maybeSingle(),
  ]);
  if (error) return { ok: false, error: "Could not load the dubs." };
  const key = await dubKey();
  const why = !key ? "Add the ElevenLabs key in Admin > Integrations first."
    : !me.dubAccess ? "AI dubbing is not switched on for you. Ask an admin (Admin > People > Feature access)."
    : !edit ? "Only people who can edit this board can start dubs."
    : !r2Ready() ? "File storage is not connected yet." : "";
  const code = board?.code ?? "";
  return {
    ok: true,
    setup: {
      dubs: (rows ?? []).map((r) => {
        const p = r.profiles as { name: string | null; email: string } | null;
        return {
          id: r.id, title: r.title, sourceUrl: r.source_url, lang: r.target_lang, langName: langName(r.target_lang),
          status: r.status as Dub["status"], error: r.error, duration: r.duration_s === null ? null : Number(r.duration_s),
          bytes: r.bytes, watermark: r.watermark, createdAt: r.created_at, readyAt: r.ready_at, expiresAt: r.expires_at,
          by: p ? (p.name || p.email) : null, cardId: r.card_id,
        };
      }),
      published: (cards ?? []).filter((c) => c.published_url && isYouTube(c.published_url)).map((c) => ({
        id: c.id, code: `${code}-${String(c.number).padStart(3, "0")}`,
        title: (c.title_chosen === "b" ? c.title_b : c.title_chosen === "c" ? c.title_c : c.title_a) || c.title_a || "Untitled",
        url: c.published_url as string,
      })),
      canDub: !why, why, credits: key ? await creditsLeft() : null,
    },
  };
}

export async function startDubs(boardId: string, input: { url: string; title: string; cardId: string | null; langs: string[] }): Promise<{ ok: true; started: number; failed: string[] } | Fail> {
  if (!isId(boardId)) return { ok: false, error: "Unknown board." };
  const { me, supabase, edit } = await access(boardId);
  if (!me.dubAccess) return { ok: false, error: "AI dubbing is not switched on for you. Ask an admin (Admin > People > Feature access)." };
  if (!edit) return { ok: false, error: "Only people who can edit this board can start dubs." };
  if (!r2Ready()) return { ok: false, error: "File storage is not connected yet." };
  const key = await dubKey();
  if (!key) return { ok: false, error: "Add the ElevenLabs key in Admin > Integrations first." };
  const url = input.url.trim();
  if (!isYouTube(url)) return { ok: false, error: "Paste a YouTube video link (youtube.com/watch?v=… or youtu.be/…)." };
  const langs = [...new Set(input.langs)].filter(isDubLang).slice(0, 10);
  if (!langs.length) return { ok: false, error: "Pick at least one language." };
  const title = (input.title.trim() || url).slice(0, 200);
  const cardId = isId(input.cardId) ? input.cardId : null;

  let started = 0;
  const failed: string[] = [];
  for (const lang of langs) {
    const r = await startDub(key, url, lang, `${title} (${langName(lang)})`);
    const { error } = await supabase.from("dubs").insert({
      board_id: boardId, card_id: cardId, created_by: me.id, title, source_url: url, target_lang: lang,
      el_id: r.ok ? r.id : null, status: r.ok ? "dubbing" : "failed", error: r.ok ? null : r.error, watermark: r.ok ? r.watermark : false,
    });
    if (r.ok && !error) started++;
    else failed.push(`${langName(lang)}: ${r.ok ? "could not save" : r.error}`);
  }
  if (started) {
    await supabase.from("activity").insert({
      board_id: boardId, card_id: cardId, actor_id: me.id, action: "board.dub",
      data: { title, langs: langs.map(langName).join(", ") },
    });
  }
  return { ok: true, started, failed };
}

/** Check the board's running dubs; save finished audio in R2. */
export async function refreshDubs(boardId: string): Promise<{ ok: true; changed: number } | Fail> {
  if (!isId(boardId)) return { ok: false, error: "Unknown board." };
  const { supabase, edit } = await access(boardId);
  if (!edit) return { ok: true, changed: 0 };
  const key = await dubKey();
  if (!key) return { ok: true, changed: 0 };
  const { data: rows } = await supabase.from("dubs").select("id, el_id, target_lang, title").eq("board_id", boardId).eq("status", "dubbing").limit(20);
  let changed = 0;
  for (const d of rows ?? []) {
    if (!d.el_id) continue;
    const s = await dubStatus(key, d.el_id);
    if (!s) continue;
    if (s.status === "failed") {
      await supabase.from("dubs").update({ status: "failed", error: (s.error || "ElevenLabs could not dub this video.").slice(0, 480) }).eq("id", d.id).eq("status", "dubbing");
      changed++;
    } else if (s.status === "dubbed") {
      const audio = await dubAudio(key, d.el_id, d.target_lang);
      if (!audio) continue; // try again on the next check
      const ext = audio.type.includes("mp4") ? "mp4" : audio.type.includes("wav") ? "wav" : "mp3";
      const storage = `boards/${boardId}/dubs/${d.id}.${ext}`;
      const put = await fetch(signR2("PUT", storage, { expires: 900, contentType: audio.type }), {
        method: "PUT", headers: { "Content-Type": audio.type }, body: audio.data,
      });
      if (!put.ok) continue;
      await supabase.from("dubs").update({ status: "ready", storage_key: storage, bytes: audio.data.length, duration_s: s.duration }).eq("id", d.id).eq("status", "dubbing");
      changed++;
    }
  }
  return { ok: true, changed };
}

export async function deleteDub(id: string): Promise<{ ok: true } | Fail> {
  if (!isId(id)) return { ok: false, error: "Unknown dub." };
  await requireMe();
  const supabase = await supabaseServer();
  const { error, count } = await supabase.from("dubs").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "Could not delete this dub (only people who can edit the board can)." };
  return { ok: true };
}
