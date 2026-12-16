// POST /api/v1/lists/{id}/restore: restores a list. Write key.
import { apiAuth, boardDo, findList, handle, ok } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: Promise<{ list: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const list = await findList((await params).list, key);
    await boardDo(key, list.board_id, "list_restore", { list_id: list.id });
    return ok({ list: await findList(list.id, key) });
  });
}
