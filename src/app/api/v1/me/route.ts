// GET /api/v1/me: the key and the admin it acts as.
import { apiAuth, handle, ok } from "@/lib/api/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    const { data: me } = await supabaseAdmin().from("profiles").select("id, name, email").eq("id", key.ownerId).maybeSingle();
    return ok({ key: { id: key.id, name: key.name, scope: key.scope, board_ids: key.boardIds }, acts_as: me });
  });
}
