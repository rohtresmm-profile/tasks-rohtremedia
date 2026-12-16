// GET /api/v1/search?q=...&limit=20: boards and cards matching text (titles, description, board name or code).
import { CARD_BRIEF, cardBrief } from "@/lib/api/card-json";
import { ApiError, apiAuth, handle, ok } from "@/lib/api/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    const sp = new URL(request.url).searchParams;
    const q = (sp.get("q") ?? "").trim().slice(0, 100).replace(/[%,()*\\]/g, " ");
    if (q.length < 2) throw new ApiError(400, "invalid", "q needs at least 2 characters.");
    const limit = Math.min(100, Math.max(1, Number(sp.get("limit")) || 20));
    const db = supabaseAdmin();
    let bq = db.from("boards").select("id, code, name").or(`name.ilike.%${q}%,code.ilike.%${q}%`).limit(limit);
    let cq = db.from("cards").select(`${CARD_BRIEF}, board_id, boards!inner(code)`).eq("is_template", false).is("archived_at", null)
      .or(`title_a.ilike.%${q}%,title_b.ilike.%${q}%,title_c.ilike.%${q}%,description.ilike.%${q}%`)
      .order("updated_at", { ascending: false }).limit(limit);
    if (key.boardIds) { bq = bq.in("id", key.boardIds); cq = cq.in("board_id", key.boardIds); }
    const [{ data: boards }, { data: cards }] = await Promise.all([bq, cq]);
    return ok({
      boards: boards ?? [],
      cards: (cards ?? []).map((c) => ({ ...cardBrief((c.boards as unknown as { code: string }).code, c), board_id: c.board_id })),
    });
  });
}
