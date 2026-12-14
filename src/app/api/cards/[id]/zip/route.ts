// "Download card (ZIP)" (Phase 6): streams a card's files and a text file of
// every field as one ZIP. Only for signed-in people who can open the card
// (row-level security decides, see src/lib/card-export.ts). The card menu
// checks first with zipCheck (export-actions.ts), so errors here are rare and
// answered as plain text.
import { getMe } from "@/lib/auth";
import { exportEntries, loadCardExport } from "@/lib/card-export";
import { supabaseServer } from "@/lib/supabase/server";
import { zipStream } from "@/lib/zip";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // big cards stream for a while

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me) return new Response("Sign in to download this card.", { status: 401 });
  const { id } = await params;
  const supabase = await supabaseServer();
  const r = await loadCardExport(supabase, id);
  if (!r.ok) return new Response(r.error, { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });

  const { entries, missingNote } = exportEntries(r.card, me.name || me.email, new URL(request.url).origin);
  const ascii = r.card.zipName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'");
  return new Response(zipStream(entries, missingNote), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(r.card.zipName).replace(/['()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
