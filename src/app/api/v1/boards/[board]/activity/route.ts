// GET /api/v1/boards/{id or code}/activity?since=ISO&limit=100: the board's log, newest first.
import { activityList } from "@/lib/api/card-json";
import { apiAuth, findBoard, handle, ok } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: Promise<{ board: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    const board = await findBoard((await params).board, key);
    return ok({ activity: await activityList(request, { board: board.id }) });
  });
}
