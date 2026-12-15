// POST /api/v1/cards/{id or code}/checklists/{checklist id}/items:
//   { "text": "...", "due_at": ISO time?, "assignee_id": user id? }. Write key.
import { itemArgs } from "@/lib/api/card-fields";
import { apiAuth, cardDo, findCard, handle, idempotent, pathId, readBody } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: Promise<{ card: string; id: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const p = await params;
    const card = await findCard(p.card, key);
    const checklist = pathId(p.id, "Checklist");
    return idempotent(request, key, async () => {
      const args = itemArgs(await readBody(request), true);
      const r = await cardDo(key, card.id, "item", { ...args, checklist_id: checklist });
      return { status: 201, body: { item_id: r.id } };
    });
  });
}
