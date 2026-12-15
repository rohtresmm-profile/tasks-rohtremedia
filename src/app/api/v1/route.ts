// GET /api/v1: checks an API key. Answers which key it is and what it may do.
import { API_RATE_PER_MINUTE, apiAuth, handle, ok } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    return ok({
      ok: true,
      key: { name: key.name, scope: key.scope, boards: key.boardIds ?? "all" },
      rate_limit_per_minute: API_RATE_PER_MINUTE,
      docs: "/api/v1/openapi.json",
    });
  });
}
