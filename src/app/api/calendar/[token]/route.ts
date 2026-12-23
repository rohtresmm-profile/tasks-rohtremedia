// GET /api/calendar/<token>.ics: the Calendar feed Power-Up (2026-12-23).
// A board's cards with a due date, as an iCalendar feed for Google Calendar,
// Outlook or Apple Calendar. The token is the board's private link; a board
// admin can replace it (the old link then stops working). No sign-in: the
// calendar app fetches it by itself every few hours.
import { appUrlFrom } from "@/lib/app-url";
import { cardCode } from "@/lib/card-code";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const stamp = (iso: string | Date) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Long lines are folded (RFC 5545: at most 75 bytes a line). */
function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (enc.encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = ""; }
    cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/i, "");
  if (!/^[0-9a-f]{48}$/.test(token)) return new Response("Not found", { status: 404 });
  const db = supabaseAdmin();
  const { data: pu } = await db.from("board_powerups").select("board_id").eq("kind", "calendar").eq("enabled", true).eq("secret", token).maybeSingle();
  if (!pu) return new Response("Not found", { status: 404 });
  const [{ data: board }, { data: cards }] = await Promise.all([
    db.from("boards").select("code, name, archived_at").eq("id", pu.board_id).maybeSingle(),
    db.from("cards").select("id, number, title_a, title_b, title_c, title_chosen, due_at, start_at, completed_at, updated_at, lists(name)")
      .eq("board_id", pu.board_id).is("archived_at", null).eq("is_template", false).not("due_at", "is", null).limit(2000),
  ]);
  if (!board || board.archived_at) return new Response("Not found", { status: 404 });

  const base = appUrlFrom(request);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//RohTre Media//Rohtrello//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(`${board.name} (Rohtrello)`)}`, "X-PUBLISHED-TTL:PT1H", "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
  ];
  const now = stamp(new Date());
  for (const c of cards ?? []) {
    if (!c.due_at) continue;
    const title = (c.title_chosen === "b" ? c.title_b : c.title_chosen === "c" ? c.title_c : c.title_a) || c.title_a || "Untitled";
    const code = cardCode(board.code, c.number);
    const due = new Date(c.due_at);
    const start = c.start_at && new Date(c.start_at) < due ? new Date(c.start_at) : new Date(due.getTime() - 30 * 60 * 1000);
    const link = `${base}/b/${board.code}?card=${c.number}`;
    const list = (c.lists as { name: string } | null)?.name;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${c.id}@rohtrello`,
      `DTSTAMP:${now}`,
      `LAST-MODIFIED:${stamp(c.updated_at)}`,
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(due)}`,
      `SUMMARY:${esc(`${c.completed_at ? "✓ " : ""}${code} · ${title}`)}`,
      `DESCRIPTION:${esc(`${list ? `List: ${list}\n` : ""}Due date of ${code} on ${board.name}.\n${link}`)}`,
      `URL:${link}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.map(fold).join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${board.code.toLowerCase()}.ics"`,
      "Cache-Control": "private, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}
