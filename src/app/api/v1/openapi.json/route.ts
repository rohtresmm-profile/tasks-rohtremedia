// GET /api/v1/openapi.json: the API description (no key needed).
import { openApi } from "@/lib/api/openapi";
import { LIVE_URL } from "@/lib/app-url";

export const dynamic = "force-dynamic";

export function GET() {
  // the API description always names the live address (owner, 2026-12-17)
  const origin = LIVE_URL;
  return Response.json(openApi(origin), { headers: { "Cache-Control": "public, max-age=300" } });
}
