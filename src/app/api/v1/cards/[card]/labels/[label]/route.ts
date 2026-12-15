// PUT    /api/v1/cards/{id or code}/labels/{label id}: adds a board label to the card. Write key.
// DELETE /api/v1/cards/{id or code}/labels/{label id}: removes it. Write key.
// Label ids: GET /api/v1/boards/{board}/labels.
import { cardJson } from "@/lib/api/card-json";
import { apiAuth, cardDo, findCard, handle, ok, pathId } from "@/lib/api/server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ card: string; label: string }> };

function run(request: Request, { params }: Ctx, op: "label_add" | "label_remove") {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const p = await params;
    const card = await findCard(p.card, key);
    await cardDo(key, card.id, op, { label_id: pathId(p.label, "Label") });
    return ok({ card: await cardJson(card.id) });
  });
}
export const PUT = (r: Request, c: Ctx) => run(r, c, "label_add");
export const DELETE = (r: Request, c: Ctx) => run(r, c, "label_remove");
