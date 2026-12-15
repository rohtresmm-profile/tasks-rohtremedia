// GET /api/v1/boards: the boards this key can open.
import { apiAuth, handle, keyAllows, ok } from "@/lib/api/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    const { data } = await supabaseAdmin().from("boards").select("id, code, name, client_name, archived_at, created_at").order("name");
    return ok({ boards: (data ?? []).filter((b) => keyAllows(key, b.id)) });
  });
}
