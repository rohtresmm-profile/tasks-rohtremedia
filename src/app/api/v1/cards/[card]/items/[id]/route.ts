// PATCH  /api/v1/cards/{id or code}/items/{item id}: { "text", "done", "due_at", "assignee_id" } (any of them). Write key.
// DELETE /api/v1/cards/{id or code}/items/{item id}. Write key.
import { itemArgs } from "@/lib/api/card-fields";
import { ApiError, apiAuth, cardDo, findCard, handle, ok, pathId, readBody } from "@/lib/api/server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ card: string; id: string }> };

export function PATCH(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const p = await params;
    const card = await findCard(p.card, key);
    const args = itemArgs(await readBody(request), false);
    if (!Object.keys(args).length) throw new ApiError(400, "invalid", "Send text, done, due_at or assignee_id.");
    await cardDo(key, card.id, "item_set", { ...args, id: pathId(p.id, "Item") });
    return ok({ updated: true });
  });
}

export function DELETE(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const p = await params;
    const card = await findCard(p.card, key);
    await cardDo(key, card.id, "item_delete", { id: pathId(p.id, "Item") });
    return ok({ deleted: true });
  });
}
