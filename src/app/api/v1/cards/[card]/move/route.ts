// POST /api/v1/cards/{id or code}/move: moves a card to another list on its board.
// Body: { "list_id": "...", "position": "top" | "bottom" | number }. Write key.
// Moving into "Ready to publish" fails with 409 not_ready and the missing parts.
import { cardJson } from "@/lib/api/card-json";
import { ApiError, apiAuth, cardWrite, findCard, handle, idempotent, readBody, UUID_RE } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: Promise<{ card: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const card = await findCard((await params).card, key);
    return idempotent(request, key, async () => {
      const body = await readBody(request);
      const listId = String(body.list_id ?? "");
      if (!UUID_RE.test(listId)) throw new ApiError(400, "invalid", "list_id must be a list id on the card's board.");
      const p = body.position ?? "bottom";
      if (!(p === "top" || p === "bottom" || (typeof p === "number" && Number.isFinite(p)))) {
        throw new ApiError(400, "invalid", 'position must be "top", "bottom" or a number.');
      }
      await cardWrite(key, "move", card.id, { list_id: listId.toLowerCase(), position: p });
      return { status: 200, body: { card: await cardJson(card.id) } };
    });
  });
}
