// GET  /api/v1/boards/{id or code}/labels: the board's labels.
// POST /api/v1/boards/{id or code}/labels: { "name": "...", "color": "green" } creates one. Write key.
//   Colours: none, or green, amber, orange, red, violet, blue, teal, lime, pink, slate,
//   each also as _dark and _light (e.g. "red_dark").
import { ApiError, apiAuth, boardDo, findBoard, handle, idempotent, ok, readBody, text } from "@/lib/api/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ board: string }> };

const labels = async (boardId: string) =>
  (await supabaseAdmin().from("board_labels").select("id, name, color, position").eq("board_id", boardId).order("position")).data ?? [];

export function GET(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    const board = await findBoard((await params).board, key);
    return ok({ labels: await labels(board.id) });
  });
}

export function POST(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const board = await findBoard((await params).board, key);
    return idempotent(request, key, async () => {
      const body = await readBody(request);
      const name = text(body, "name", 40, false) ?? "";
      const color = text(body, "color", 20, false) || "none";
      if (!name && color === "none") throw new ApiError(400, "invalid", "A label needs a name, a colour, or both.");
      const r = await boardDo(key, board.id, "label", { name, color });
      return { status: 201, body: { label: (await labels(board.id)).find((l) => l.id === r.id) } };
    });
  });
}
