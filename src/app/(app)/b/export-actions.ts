"use server";

// Phase 6: the check before "Download card (ZIP)" starts, so problems show as
// a message on the card instead of a failed download.
import { getMe } from "@/lib/auth";
import { loadCardExport } from "@/lib/card-export";
import { supabaseServer } from "@/lib/supabase/server";

export async function zipCheck(cardId: string): Promise<{ ok: true; files: number; bytes: number; url: string } | { ok: false; error: string }> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in again to download this card." };
  const r = await loadCardExport(await supabaseServer(), cardId);
  if (!r.ok) return r;
  return { ok: true, files: r.card.files.length, bytes: r.card.bytes, url: `/api/cards/${cardId}/zip` };
}
