// GET /api/v1/openapi.json: the API description (no key needed).
import { openApi } from "@/lib/api/openapi";
import { appUrlFrom } from "@/lib/app-url";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const origin = appUrlFrom(request);
  return Response.json(openApi(origin), { headers: { "Cache-Control": "public, max-age=300" } });
}
