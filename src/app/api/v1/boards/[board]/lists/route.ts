// GET  /api/v1/boards/{id or code}/lists: the board's open lists, in order (?archived=true for archived ones).
// POST /api/v1/boards/{id or code}/lists: { "name": "...", "position": "top" | "bottom" } creates a list. Write key.
import { ApiError, apiAuth, boardDo, findBoard, handle, idempotent, ok, readBody, text } from "@/lib/api/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ board: string }> };

export function GET(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    const board = await findBoard((await params).board, key);
    const archived = new URL(request.url).searchParams.get("archived") === "true";
    let q = supabaseAdmin().from("lists").select("id, name, kind, position, color, archived_at").eq("board_id", board.id).order("position");
    q = archived ? q.not("archived_at", "is", null) : q.is("archived_at", null);
    const { data } = await q;
    return ok({ board_id: board.id, lists: data ?? [] });
  });
}

export function POST(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const board = await findBoard((await params).board, key);
    return idempotent(request, key, async () => {
      const body = await readBody(request);
      const name = text(body, "name", 60)!;
      const position = body.position ?? "bottom";
      if (position !== "top" && position !== "bottom") throw new ApiError(400, "invalid", 'position must be "top" or "bottom".');
      const r = await boardDo(key, board.id, "list_create", { name, position });
      const { data } = await supabaseAdmin().from("lists").select("id, name, kind, position, color").eq("id", r.id).maybeSingle();
      return { status: 201, body: { list: data } };
    });
  });
}
