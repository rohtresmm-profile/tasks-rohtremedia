// GET /api/v1/lists/{id}/cards: the open cards in a list, in order (short form;
// GET /api/v1/cards/{id} gives every field).
import { CARD_BRIEF, cardBrief } from "@/lib/api/card-json";
import { ApiError, apiAuth, assertBoard, handle, ok, UUID_RE } from "@/lib/api/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: Promise<{ list: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    const id = (await params).list;
    if (!UUID_RE.test(id)) throw new ApiError(404, "not_found", "List not found.");
    const db = supabaseAdmin();
    const { data: list } = await db.from("lists").select("id, name, kind, board_id, boards(code)").eq("id", id.toLowerCase()).maybeSingle();
    if (!list) throw new ApiError(404, "not_found", "List not found.");
    assertBoard(key, list.board_id);
    const code = (list.boards as unknown as { code: string }).code;
    const { data } = await db.from("cards").select(CARD_BRIEF).eq("list_id", list.id).is("archived_at", null).eq("is_template", false).order("position");
    return ok({ list: { id: list.id, name: list.name, kind: list.kind, board_id: list.board_id }, cards: (data ?? []).map((c) => cardBrief(code, c)) });
  });
}
