// GET /api/v1/boards/{id or code}/fields: the board's custom fields, with dropdown options.
import { apiAuth, findBoard, handle, ok } from "@/lib/api/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: Promise<{ board: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    const board = await findBoard((await params).board, key);
    const { data } = await supabaseAdmin().from("custom_fields")
      .select("id, name, type, position, required, show_on_front, custom_field_options(id, name, color, position)")
      .eq("board_id", board.id).order("position");
    return ok({
      fields: (data ?? []).map(({ custom_field_options: o, ...f }) => ({
        ...f, options: f.type === "dropdown" ? (o ?? []).sort((a, b) => a.position - b.position).map((x) => ({ id: x.id, name: x.name, color: x.color })) : undefined,
      })),
    });
  });
}
