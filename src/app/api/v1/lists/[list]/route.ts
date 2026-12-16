// GET   /api/v1/lists/{id}: one list.
// PATCH /api/v1/lists/{id}: { "name"?: "...", "color"?: "green" | ... | null }. Write key.
import { ApiError, apiAuth, boardDo, findList, handle, ok, readBody, text } from "@/lib/api/server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ list: string }> };
const COLORS = ["green", "amber", "orange", "red", "violet", "blue", "teal", "lime", "pink", "slate"];

export function GET(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    return ok({ list: await findList((await params).list, key) });
  });
}

export function PATCH(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const list = await findList((await params).list, key);
    const body = await readBody(request);
    const args: Record<string, unknown> = {};
    if ("name" in body) args.name = text(body, "name", 60);
    if ("color" in body) {
      if (body.color !== null && !COLORS.includes(String(body.color))) throw new ApiError(400, "invalid", `color must be null or one of ${COLORS.join(", ")}.`);
      args.color = body.color;
    }
    if (!Object.keys(args).length) throw new ApiError(400, "invalid", "Send name and/or color.");
    await boardDo(key, list.board_id, "list_update", { ...args, list_id: list.id });
    return ok({ list: await findList(list.id, key) });
  });
}
