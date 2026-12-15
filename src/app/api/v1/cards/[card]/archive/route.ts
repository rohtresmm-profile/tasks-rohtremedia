// POST /api/v1/cards/{id or code}/archive: archives the card (it can be restored, like in the app). Write key.
import { cardJson } from "@/lib/api/card-json";
import { apiAuth, cardDo, findCard, handle, ok } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: Promise<{ card: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const card = await findCard((await params).card, key);
    await cardDo(key, card.id, "archive");
    return ok({ card: await cardJson(card.id) });
  });
}
