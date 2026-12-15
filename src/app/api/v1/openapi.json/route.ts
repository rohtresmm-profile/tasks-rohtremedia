// GET /api/v1/openapi.json: the API description (no key needed).
import { openApi } from "@/lib/api/openapi";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const origin = (process.env.APP_URL ?? "").trim().replace(/\/+$/, "") || new URL(request.url).origin;
  return Response.json(openApi(origin), { headers: { "Cache-Control": "public, max-age=300" } });
}
