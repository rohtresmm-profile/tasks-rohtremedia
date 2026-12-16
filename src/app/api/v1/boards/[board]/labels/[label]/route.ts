// PATCH  /api/v1/boards/{id or code}/labels/{label id}: { "name"?, "color"? }. Write key.
// DELETE /api/v1/boards/{id or code}/labels/{label id}: removes it from the board and every card. Write key.
import { ApiError, apiAuth, boardDo, findBoard, handle, ok, pathId, readBody, text } from "@/lib/api/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ board: string; label: string }> };

export function PATCH(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const p = await params;
    const board = await findBoard(p.board, key);
    const label = pathId(p.label, "Label");
    const body = await readBody(request);
    const args: Record<string, unknown> = {};
    if ("name" in body) args.name = text(body, "name", 40, false) ?? "";
    if ("color" in body) args.color = text(body, "color", 20, false) || "none";
    if (!Object.keys(args).length) throw new ApiError(400, "invalid", "Send name and/or color.");
    await boardDo(key, board.id, "label_update", { ...args, label_id: label });
    const { data } = await supabaseAdmin().from("board_labels").select("id, name, color, position").eq("id", label).maybeSingle();
    return ok({ label: data });
  });
}

export function DELETE(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const p = await params;
    const board = await findBoard(p.board, key);
    await boardDo(key, board.id, "label_delete", { label_id: pathId(p.label, "Label") });
    return ok({ deleted: true });
  });
}
