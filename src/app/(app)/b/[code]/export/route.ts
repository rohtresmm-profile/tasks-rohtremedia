// Board export (phase 4.5B, board menu > Print, export and share):
//   /b/CODE/export?format=json  every list and card field, labels, members
//   /b/CODE/export?format=csv   one row per card, for a spreadsheet
// Runs as the signed-in person, so row-level security limits it to boards
// they can open. Useful before the 15-day clean-up deletes finished cards.
// Files are not included (they get their own ZIP export with uploads).
import { NextResponse, type NextRequest } from "next/server";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  // Neutralise spreadsheet formulas, then quote.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  await requireMe();
  const { code: raw } = await params;
  const code = raw.toUpperCase();
  const format = request.nextUrl.searchParams.get("format") === "csv" ? "csv" : "json";
  if (!/^[A-Z][A-Z0-9]{1,5}$/.test(code)) return new NextResponse("Not found", { status: 404 });
  const supabase = await supabaseServer();
  const { data: board } = await supabase.from("boards").select("id, name, code, client_name, description, created_at").eq("code", code).maybeSingle();
  if (!board) return new NextResponse("Not found", { status: 404 });

  const [{ data: lists }, { data: cards }, { data: labels }, { data: members }] = await Promise.all([
    supabase.from("lists").select("id, name, kind, position, archived_at").eq("board_id", board.id).order("position"),
    supabase.from("cards").select("id, number, list_id, position, title_a, title_b, title_c, title_chosen, thumbnail_chosen, description, script, final_render_url, published_url, due_at, done_at, expires_at, archived_at, created_at, updated_at").eq("board_id", board.id).order("number"),
    supabase.from("board_labels").select("id, name, color").eq("board_id", board.id).order("position"),
    supabase.from("board_members").select("user_id, role").eq("board_id", board.id),
  ]);
  const cardIds = (cards ?? []).map((c) => c.id);
  const [{ data: cardLabels }, { data: cardMembers }, { data: people }] = await Promise.all([
    cardIds.length ? supabase.from("card_labels").select("card_id, label_id").in("card_id", cardIds) : Promise.resolve({ data: [] as { card_id: string; label_id: string }[] }),
    cardIds.length ? supabase.from("card_members").select("card_id, user_id").in("card_id", cardIds) : Promise.resolve({ data: [] as { card_id: string; user_id: string }[] }),
    supabase.from("profiles").select("id, name, email"),
  ]);
  const listName = new Map((lists ?? []).map((l) => [l.id, l.name]));
  const labelName = new Map((labels ?? []).map((l) => [l.id, l.name || l.color]));
  const personName = new Map((people ?? []).map((p) => [p.id, p.name || p.email]));
  const cardCode = (n: number) => `${board.code}-${String(n).padStart(3, "0")}`;
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === "csv") {
    const head = ["code", "list", "title A", "title B", "title C", "chosen title", "description", "script words", "Frame.io link", "YouTube link", "labels", "members", "due", "archived", "done at", "expires at", "created", "updated"];
    const rows = (cards ?? []).map((c) => [
      cardCode(c.number), listName.get(c.list_id) ?? "", c.title_a, c.title_b, c.title_c, c.title_chosen?.toUpperCase() ?? "",
      c.description, c.script ? c.script.trim().split(/\s+/).length : 0, c.final_render_url, c.published_url,
      (cardLabels ?? []).filter((x) => x.card_id === c.id).map((x) => labelName.get(x.label_id)).join("; "),
      (cardMembers ?? []).filter((x) => x.card_id === c.id).map((x) => personName.get(x.user_id)).join("; "),
      c.due_at, c.archived_at ? "yes" : "", c.done_at, c.expires_at, c.created_at, c.updated_at,
    ]);
    const body = "﻿" + [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
    return new NextResponse(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${board.code}-cards-${stamp}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const doc = {
    exported_at: new Date().toISOString(),
    board: { ...board },
    lists: lists ?? [],
    labels: labels ?? [],
    members: (members ?? []).map((m) => ({ user_id: m.user_id, name: personName.get(m.user_id) ?? "", role: m.role })),
    cards: (cards ?? []).map((c) => ({
      ...c,
      code: cardCode(c.number),
      list_name: listName.get(c.list_id) ?? "",
      label_ids: (cardLabels ?? []).filter((x) => x.card_id === c.id).map((x) => x.label_id),
      member_ids: (cardMembers ?? []).filter((x) => x.card_id === c.id).map((x) => x.user_id),
    })),
    note: "Files (thumbnails, voice-over, copyright screenshot) are not included in this export.",
  };
  return new NextResponse(JSON.stringify(doc, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${board.code}-board-${stamp}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
