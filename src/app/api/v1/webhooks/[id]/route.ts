// GET    /api/v1/webhooks/{id}: one webhook (without its secret).
// PATCH  /api/v1/webhooks/{id}: { "active": true | false }. Write key.
// DELETE /api/v1/webhooks/{id}. Write key.
import { ApiError, apiAuth, handle, HOOK_FIELDS, keyAllows, ok, pathId, readBody, type ApiKey } from "@/lib/api/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

async function find(id: string, key: ApiKey) {
  const { data } = await supabaseAdmin().from("webhooks").select(HOOK_FIELDS).eq("id", pathId(id, "Webhook")).eq("format", "rohtrello").maybeSingle();
  const allowed = data && (!key.boardIds || (data.board_ids ?? []).length > 0 && (data.board_ids ?? []).every((b) => keyAllows(key, b)));
  if (!data || !allowed) throw new ApiError(404, "not_found", "Webhook not found.");
  return data;
}

export function GET(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    return ok({ webhook: await find((await params).id, key) });
  });
}

export function PATCH(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const hook = await find((await params).id, key);
    const body = await readBody(request);
    if (typeof body.active !== "boolean") throw new ApiError(400, "invalid", "Send { \"active\": true | false }.");
    await supabaseAdmin().from("webhooks").update({ active: body.active }).eq("id", hook.id);
    return ok({ webhook: await find(hook.id, key) });
  });
}

export function DELETE(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const hook = await find((await params).id, key);
    await supabaseAdmin().from("webhooks").delete().eq("id", hook.id);
    return ok({ deleted: true });
  });
}
