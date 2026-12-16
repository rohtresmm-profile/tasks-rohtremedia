// POST /api/v1/cards/{id or code}/copy: { "list_id"?: "...", "title"?: "..." }. Write key.
//   Copies the card's text, checklists and labels into a list on the same board (files are not copied).
import { cardJson } from "@/lib/api/card-json";
import { ApiError, apiAuth, cardExtra, findCard, handle, idempotent, readBody, text, UUID_RE } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: Promise<{ card: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const card = await findCard((await params).card, key);
    return idempotent(request, key, async () => {
      const body = await readBody(request);
      if (body.list_id !== undefined && (typeof body.list_id !== "string" || !UUID_RE.test(body.list_id))) throw new ApiError(400, "invalid", "list_id must be a list id.");
      const r = await cardExtra(key, card.id, "copy", { list_id: body.list_id ? String(body.list_id).toLowerCase() : undefined, title: text(body, "title", 200, false) });
      return { status: 201, body: { card: await cardJson(r.id) } };
    });
  });
}
