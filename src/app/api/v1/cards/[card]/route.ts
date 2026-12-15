// GET   /api/v1/cards/{id or code}: every field of a card (files with signed links).
// PATCH /api/v1/cards/{id or code}: changes fields. Write key.
//   Fields: title (the chosen title), title_a, title_b, title_c, title_chosen,
//   thumbnail_chosen, description, final_render_url, published_url, due_at, completed.
import { cardJson } from "@/lib/api/card-json";
import { patchArgs } from "@/lib/api/card-fields";
import { ApiError, apiAuth, cardWrite, findCard, handle, ok, readBody } from "@/lib/api/server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ card: string }> };

export function GET(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    const card = await findCard((await params).card, key);
    return ok({ card: await cardJson(card.id) });
  });
}

export function PATCH(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const card = await findCard((await params).card, key);
    const args = patchArgs(await readBody(request));
    if (!Object.keys(args).length) throw new ApiError(400, "invalid", "Send at least one field to change.");
    await cardWrite(key, "patch", card.id, args);
    return ok({ card: await cardJson(card.id) });
  });
}
