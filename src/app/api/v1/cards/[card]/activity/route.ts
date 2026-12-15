// GET /api/v1/cards/{id or code}/activity?since=ISO&limit=100: the card's log, newest first.
import { activityList } from "@/lib/api/card-json";
import { apiAuth, findCard, handle, ok } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: Promise<{ card: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    const card = await findCard((await params).card, key);
    return ok({ activity: await activityList(request, { card: card.id }) });
  });
}
