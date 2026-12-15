// PUT    /api/v1/cards/{id or code}/members/{user id}: adds a person (they must be on the board). Write key.
// DELETE /api/v1/cards/{id or code}/members/{user id}: removes them. Write key.
// User ids: GET /api/v1/boards/{board}/members.
import { cardJson } from "@/lib/api/card-json";
import { apiAuth, cardDo, findCard, handle, ok, pathId } from "@/lib/api/server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ card: string; user: string }> };

function run(request: Request, { params }: Ctx, op: "member_add" | "member_remove") {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const p = await params;
    const card = await findCard(p.card, key);
    await cardDo(key, card.id, op, { user_id: pathId(p.user, "Person") });
    return ok({ card: await cardJson(card.id) });
  });
}
export const PUT = (r: Request, c: Ctx) => run(r, c, "member_add");
export const DELETE = (r: Request, c: Ctx) => run(r, c, "member_remove");
