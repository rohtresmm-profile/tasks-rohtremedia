// GET /api/v1/boards/{id or code}/members: people on the board (with their board role) and the admins,
// who can open every board. Use these ids for card members, checklist assignees and member fields.
import { apiAuth, findBoard, handle, ok } from "@/lib/api/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: Promise<{ board: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    const board = await findBoard((await params).board, key);
    const db = supabaseAdmin();
    const [{ data: members }, { data: admins }] = await Promise.all([
      db.from("board_members").select("role, user:profiles!board_members_user_id_fkey(id, name, email, suspended_at)").eq("board_id", board.id),
      db.from("profiles").select("id, name, email").eq("is_owner", true).is("suspended_at", null),
    ]);
    const out = new Map<string, { id: string; name: string; email: string; role: string }>();
    for (const a of admins ?? []) out.set(a.id, { ...a, role: "admin" });
    for (const m of members ?? []) {
      const u = m.user as unknown as { id: string; name: string; email: string; suspended_at: string | null } | null;
      if (u && !u.suspended_at && !out.has(u.id)) out.set(u.id, { id: u.id, name: u.name, email: u.email, role: m.role });
    }
    return ok({ members: [...out.values()] });
  });
}
