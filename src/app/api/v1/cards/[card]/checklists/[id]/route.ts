// DELETE /api/v1/cards/{id or code}/checklists/{checklist id}: removes it with its items. Write key.
import { apiAuth, cardDo, findCard, handle, ok, pathId } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export function DELETE(request: Request, { params }: { params: Promise<{ card: string; id: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const p = await params;
    const card = await findCard(p.card, key);
    await cardDo(key, card.id, "checklist_delete", { id: pathId(p.id, "Checklist") });
    return ok({ deleted: true });
  });
}
