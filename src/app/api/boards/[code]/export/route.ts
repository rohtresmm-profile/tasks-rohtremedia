// /b/{CODE}.json (rewritten here by src/proxy.ts): the whole board as JSON,
// like Trello's board export. Signed-in admins only. Includes board, members,
// labels, custom fields, lists, every card (files as names, no links) and the
// latest 300 activity lines. IDs never change, so n8n can use them.
import { getMe } from "@/lib/auth";
import { cardCode } from "@/lib/card-code";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const CARD = `id, number, list_id, position, title_a, title_b, title_c, title_chosen, thumbnail_chosen, description, script,
  final_render_url, published_url, due_at, completed_at, archived_at, created_at, updated_at, done_at, expires_at, expiry_reason, is_template,
  attachments(id, slot, file_name, mime, bytes, is_current, deleted_at, uploaded_at),
  card_labels(label_id), card_members(user_id),
  card_links(kind, title, url, position),
  checklists(id, title, position, checklist_items(id, text, done, position, due_at, assignee_id)),
  card_field_values(field_id, option_id, value_text, value_number, value_date, value_bool, member_id),
  comments(id, body, created_at, edited_at, author_id)`;

export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const me = await getMe();
  if (!me?.isOwner) return Response.json({ error: { code: "forbidden", message: "Only a signed-in admin can export a board." } }, { status: 403 });
  const db = supabaseAdmin();
  const code = (await params).code.toUpperCase();
  const { data: board } = await db.from("boards").select("*").eq("code", code).maybeSingle();
  if (!board) return Response.json({ error: { code: "not_found", message: "Board not found." } }, { status: 404 });

  const [members, labels, fields, lists, cards, activity] = await Promise.all([
    db.from("board_members").select("role, user:profiles!board_members_user_id_fkey(id, name, email)").eq("board_id", board.id),
    db.from("board_labels").select("id, name, color, position").eq("board_id", board.id).order("position"),
    db.from("custom_fields").select("id, name, type, position, custom_field_options(id, name, color, position)").eq("board_id", board.id).order("position"),
    db.from("lists").select("id, name, kind, position, color, pinned, archived_at").eq("board_id", board.id).order("position"),
    db.from("cards").select(CARD).eq("board_id", board.id).order("position"),
    db.from("activity").select("id, card_id, actor_id, action, data, at").eq("board_id", board.id).order("at", { ascending: false }).limit(300),
  ]);
  const err = [members, labels, fields, lists, cards, activity].find((r) => r.error)?.error;
  if (err) return Response.json({ error: { code: "server_error", message: "Could not read the board." } }, { status: 500 });

  const body = {
    exported_at: new Date().toISOString(),
    exported_by: { id: me.id, name: me.name, email: me.email },
    board,
    members: (members.data ?? []).map((m) => ({ role: m.role, ...(m.user as unknown as object) })),
    labels: labels.data ?? [],
    custom_fields: fields.data ?? [],
    lists: lists.data ?? [],
    cards: (cards.data ?? []).map((c) => ({
      ...c,
      code: cardCode(board.code, c.number),
      attachments: (c.attachments ?? []).filter((a) => !a.deleted_at && a.is_current),
    })),
    activity: activity.data ?? [],
  };
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `inline; filename="${board.code}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
