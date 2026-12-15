// POST /api/v1/cards/{id or code}/checklists: { "title": "...", "items": ["...", ...] }. Write key.
// The card (GET /api/v1/cards/{id}) lists checklists with their items.
import { cardJson } from "@/lib/api/card-json";
import { ApiError, apiAuth, cardDo, findCard, handle, idempotent, readBody, text } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: Promise<{ card: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const card = await findCard((await params).card, key);
    return idempotent(request, key, async () => {
      const body = await readBody(request);
      const title = text(body, "title", 120, false) || "Checklist";
      const items = body.items ?? [];
      if (!Array.isArray(items) || items.length > 50 || items.some((i) => typeof i !== "string" || !i.trim() || i.trim().length > 500)) {
        throw new ApiError(400, "invalid", "items must be a list of up to 50 texts (500 characters each).");
      }
      const r = await cardDo(key, card.id, "checklist", { title });
      for (const t of items as string[]) await cardDo(key, card.id, "item", { checklist_id: r.id, text: t.trim() });
      return { status: 201, body: { checklist_id: r.id, card: await cardJson(card.id) } };
    });
  });
}
