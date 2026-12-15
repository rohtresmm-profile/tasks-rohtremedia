// DELETE /api/v1/cards/{id or code}/links/{link id}. Write key.
import { apiAuth, cardDo, findCard, handle, ok, pathId } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export function DELETE(request: Request, { params }: { params: Promise<{ card: string; id: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const p = await params;
    const card = await findCard(p.card, key);
    await cardDo(key, card.id, "link_delete", { id: pathId(p.id, "Link") });
    return ok({ deleted: true });
  });
}
