// GET /api/v1/boards/{id or code}: one board with its open lists.
import { apiAuth, findBoard, handle, ok } from "@/lib/api/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: Promise<{ board: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    const board = await findBoard((await params).board, key);
    const { data: lists } = await supabaseAdmin().from("lists").select("id, name, kind, position, color")
      .eq("board_id", board.id).is("archived_at", null).order("position");
    return ok({ board: { ...board, lists: lists ?? [] } });
  });
}
