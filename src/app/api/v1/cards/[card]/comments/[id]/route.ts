// PATCH  /api/v1/cards/{id or code}/comments/{comment id}: { "body": "..." } (only comments written with this key's admin). Write key.
// DELETE /api/v1/cards/{id or code}/comments/{comment id}. Write key.
import { apiAuth, cardDo, cardExtra, findCard, handle, ok, pathId, readBody, text } from "@/lib/api/server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ card: string; id: string }> };

export function PATCH(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const p = await params;
    const card = await findCard(p.card, key);
    const body = text(await readBody(request), "body", 5000)!;
    await cardExtra(key, card.id, "comment_edit", { id: pathId(p.id, "Comment"), body });
    return ok({ updated: true });
  });
}

export function DELETE(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const p = await params;
    const card = await findCard(p.card, key);
    await cardDo(key, card.id, "comment_delete", { id: pathId(p.id, "Comment") });
    return ok({ deleted: true });
  });
}
