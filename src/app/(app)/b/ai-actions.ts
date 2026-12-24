"use server";

// Phase 8: AI rewrite on a card.
//   runAiRewrite        reads thumbnails A, B, C and the current script, asks
//                       OpenAI, and keeps the suggestion on the card
//   applyAiSuggestion   copies chosen parts of a suggestion into the card's
//                       titles and description (the normal save rules apply)
// Only people who may edit the card can run or use it. Limits keep the cost
// small: one run per card every 15 seconds, 60 runs per person a day.
import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import { runAiRewrite as callOpenAi, aiReady, type Abc, type AiThumb } from "@/lib/ai-rewrite";
import { r2Ready } from "@/lib/r2";
import { supabaseServer } from "@/lib/supabase/server";
import { saveDescription, saveTitles } from "./actions";

type Fail = { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const PER_DAY = 60;
const COOLDOWN_MS = 15_000;

async function editableCard(cardId: string) {
  const me = await requireMe();
  const supabase = await supabaseServer();
  const { data: card } = await supabase.from("cards")
    .select("id, board_id, archived_at, title_a, title_b, title_c, title_chosen, thumbnail_chosen, script, boards(code)")
    .eq("id", cardId).maybeSingle();
  if (!card) return null;
  let can = me.isOwner;
  if (!can) {
    const { data: m } = await supabase.from("board_members").select("role").eq("board_id", card.board_id).eq("user_id", me.id).maybeSingle();
    can = m?.role === "manager" || m?.role === "editor";
  }
  if (!can || card.archived_at) return null;
  return { me, supabase, card, code: (card.boards as { code: string } | null)?.code ?? "" };
}

/** AI features are switched on per person by an admin (Admin > People). */
const NO_AI = "AI features are not switched on for you. Ask an admin to turn them on in Admin > People.";

export async function runAiRewrite(cardId: string): Promise<{ ok: true; titles: Partial<Record<Abc, string>>; description: string } | Fail> {
  if (!isId(cardId)) return { ok: false, error: "Unknown card." };
  if (!(await requireMe()).aiAccess) return { ok: false, error: NO_AI };
  if (!(await aiReady())) return { ok: false, error: "AI rewrite is not connected yet. Add the OpenAI key in Admin > Integrations (or OPENAI_API_KEY on the server)." };
  if (!r2Ready()) return { ok: false, error: "File storage is not connected, so the thumbnails cannot be read." };
  const c = await editableCard(cardId);
  if (!c) return { ok: false, error: "You cannot run AI rewrite on this card." };

  // The script is the newest version in Attachments (the .txt file uploaded or pasted last);
  // the card's own script text is only used if the card has no versions.
  const { data: version } = await c.supabase.from("script_versions").select("body")
    .eq("card_id", cardId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const script = (version?.body ?? c.card.script ?? "").trim();
  if (!script) return { ok: false, error: "Add the script first: attach the script .txt file under Attachments. The AI writes from the script." };
  const { data: files } = await c.supabase.from("attachments").select("slot, storage_key, mime")
    .eq("card_id", cardId).in("slot", ["thumb_a", "thumb_b", "thumb_c"]).eq("is_current", true).is("deleted_at", null);
  const thumbs: AiThumb[] = (files ?? []).map((f) => ({ option: f.slot.slice(-1) as Abc, key: f.storage_key, mime: f.mime }))
    .sort((x, y) => x.option.localeCompare(y.option));
  if (!thumbs.length) return { ok: false, error: "Upload at least one thumbnail first. Each title is written for its thumbnail." };

  const since = new Date(Date.now() - 86_400_000).toISOString();
  const [{ count }, { data: last }] = await Promise.all([
    c.supabase.from("ai_suggestions").select("id", { count: "exact", head: true }).eq("created_by", c.me.id).gte("created_at", since),
    c.supabase.from("ai_suggestions").select("created_at").eq("card_id", cardId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if ((count ?? 0) >= PER_DAY) return { ok: false, error: `You have used AI rewrite ${PER_DAY} times in the last 24 hours. Please try again later.` };
  if (last && Date.now() - new Date(last.created_at).getTime() < COOLDOWN_MS) return { ok: false, error: "A suggestion was just made for this card. Wait a few seconds, then run it again." };

  const r = await callOpenAi({ script, workingTitle: c.card.title_a ?? "", thumbs });
  if (!r.ok) return r;
  const { error } = await c.supabase.from("ai_suggestions").insert({
    card_id: cardId, titles: r.result.titles, description: r.result.description, hashtags: r.result.hashtags,
    model: r.result.model.slice(0, 80), input_tokens: r.result.inputTokens, output_tokens: r.result.outputTokens, created_by: c.me.id,
  });
  if (error) return { ok: false, error: "The suggestion was made but could not be saved. Please try again." };
  revalidatePath(`/b/${c.code}`);
  return { ok: true, titles: r.result.titles, description: r.result.description };
}

export async function applyAiSuggestion(suggestionId: string, what: { titles?: Abc[]; description?: boolean }): Promise<{ ok: true } | Fail> {
  if (!isId(suggestionId)) return { ok: false, error: "Unknown suggestion." };
  if (!(await requireMe()).aiAccess) return { ok: false, error: NO_AI };
  const supabase = await supabaseServer();
  const { data: s } = await supabase.from("ai_suggestions").select("card_id, titles, description").eq("id", suggestionId).maybeSingle();
  if (!s) return { ok: false, error: "That suggestion is gone." };
  const c = await editableCard(s.card_id);
  if (!c) return { ok: false, error: "You cannot change this card." };

  const picked = (what.titles ?? []).filter((o): o is Abc => o === "a" || o === "b" || o === "c");
  if (picked.length) {
    const sug = (s.titles ?? {}) as Partial<Record<Abc, string>>;
    const next: Record<Abc, string> = { a: c.card.title_a ?? "", b: c.card.title_b ?? "", c: c.card.title_c ?? "" };
    for (const o of picked) if (sug[o]?.trim()) next[o] = sug[o]!.trim();
    if (!next.a.trim()) {
      // Title A is required: fill it from the first suggested title.
      const first = (["a", "b", "c"] as const).find((o) => next[o].trim());
      if (!first) return { ok: false, error: "This suggestion has no title to use." };
      next.a = next[first];
    }
    const prefer = [c.card.title_chosen, c.card.thumbnail_chosen, "a", "b", "c"] as (Abc | null)[];
    const chosen = prefer.find((o): o is Abc => Boolean(o && next[o].trim()))!;
    const r = await saveTitles(c.card.id, next.a, next.b, next.c, chosen);
    if (!r.ok) return { ok: false, error: r.error ?? "Could not save the titles." };
  }
  if (what.description) {
    if (!s.description.trim()) return { ok: false, error: "This suggestion has no description." };
    const r = await saveDescription(c.card.id, s.description);
    if (!r.ok) return { ok: false, error: r.error ?? "Could not save the description." };
  }
  revalidatePath(`/b/${c.code}`);
  return { ok: true };
}
