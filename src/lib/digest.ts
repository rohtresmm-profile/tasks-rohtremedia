import "server-only";

// The daily email digest (Phase 6). Once a day /api/cron/digest emails each
// person (Settings > Notifications switch on, not suspended) what needs them:
//   - their cards that are overdue, or due within 24 hours
//   - checklist items assigned to them that are overdue or due within 24 hours
//   - their unread notifications from the last 24 hours
//   - managers and admins: cards the 15-day rule deletes within 3 days (the
//     "day 12" warning) and cards finished in the last 24 hours, on the
//     boards they manage (admins: every board)
// Nothing to report: no email. Each person gets at most one digest per
// India-time day (profiles.digest_sent_on), however often the job runs.
//
// Email is sent with Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email).
// Server environment only:
//   RESEND_API_KEY  Resend API key (Sending access)
//   DIGEST_FROM     sender, on a domain verified in Resend, e.g. Rohtrello <rohtrello@your-domain>
//   APP_URL         the address people open Rohtrello at (links in the email);
//                   without it the job uses the address it was called on
import { cardCode } from "./card-code";
import { integrationKey, integrationOption } from "@/lib/integrations";
import { EMAIL_LOGO_CID, EMAIL_LOGO_PNG_BASE64 } from "./email-logo";
import { istParts } from "./due";
import { APP_TIME_ZONE, fmtDateTime } from "./format";
import { supabaseAdmin } from "./supabase/admin";

type Admin = ReturnType<typeof supabaseAdmin>;
type Person = { id: string; email: string; name: string; is_owner: boolean };
type Line = { code: string; title: string; href: string; note: string };
type Section = { title: string; lines: Line[]; more: number };
type TitleCols = { title_a: string | null; title_b: string | null; title_c: string | null; title_chosen: string | null };

const HOUR = 3_600_000;
const SHOW = 12; // lines per section; the rest are counted

/** True when the email service settings are present. */
// Key and sender: Admin > Integrations first, else RESEND_API_KEY / DIGEST_FROM.
export const emailReady = async () => (await integrationKey("resend")).length > 10 && /@/.test(await integrationOption("resend", "from"));

/** Today's date in India time, e.g. "2026-12-14". */
export const istToday = (now = new Date()) => istParts(now.toISOString()).date;

const titleOf = (c: TitleCols) =>
  (c.title_chosen === "b" ? c.title_b : c.title_chosen === "c" ? c.title_c : c.title_a) || c.title_a || c.title_b || c.title_c || "Untitled";
const name = (p: { name: string; email: string } | null | undefined) => (p ? p.name || p.email : "Someone");
const LONG_DATE = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: APP_TIME_ZONE });

function section(title: string, lines: Line[]): Section {
  return { title, lines: lines.slice(0, SHOW), more: Math.max(0, lines.length - SHOW) };
}

/** Everything that needs this person today. */
export async function buildDigest(admin: Admin, who: Person, appUrl: string, now = new Date()) {
  const t = now.getTime();
  const iso = (ms: number) => new Date(ms).toISOString();
  const since = iso(t - 24 * HOUR);
  const in24 = iso(t + 24 * HOUR);
  const link = (code: string, n?: number) => `${appUrl}/b/${encodeURIComponent(code)}${n ? `?card=${n}` : ""}`;

  type CardRow = TitleCols & {
    id: string; number: number; due_at: string | null; completed_at: string | null; archived_at: string | null; done_at: string | null;
    boards: { code: string; archived_at: string | null } | null; lists: { kind: string } | null;
  };
  const [{ data: mine }, { data: items }, { data: notes }] = await Promise.all([
    admin.from("card_members")
      .select("cards(id, number, title_a, title_b, title_c, title_chosen, due_at, completed_at, archived_at, done_at, boards(code, archived_at), lists(kind))")
      .eq("user_id", who.id),
    admin.from("checklist_items")
      .select("text, due_at, checklists(cards(number, title_a, title_b, title_c, title_chosen, archived_at, done_at, boards(code, archived_at)))")
      .eq("assignee_id", who.id).eq("done", false).not("due_at", "is", null).lt("due_at", in24).order("due_at"),
    admin.from("notifications")
      .select("kind, data, created_at, actor:profiles!notifications_actor_id_fkey(name, email)")
      .eq("user_id", who.id).is("read_at", null).gte("created_at", since).order("created_at", { ascending: false }).limit(60),
  ]);

  const open = (mine ?? []).map((r) => r.cards as unknown as CardRow | null)
    .filter((c): c is CardRow => Boolean(c && c.due_at && !c.completed_at && !c.archived_at && !c.done_at && c.lists?.kind !== "done" && c.boards && !c.boards.archived_at))
    .sort((a, b) => (a.due_at! < b.due_at! ? -1 : 1));
  const cardLine = (c: CardRow, note: string): Line => ({ code: cardCode(c.boards!.code, c.number), title: titleOf(c), href: link(c.boards!.code, c.number), note });
  const overdue = open.filter((c) => new Date(c.due_at!).getTime() < t).map((c) => cardLine(c, `was due ${fmtDateTime(c.due_at)}`));
  const soon = open.filter((c) => { const d = new Date(c.due_at!).getTime(); return d >= t && d < t + 24 * HOUR; })
    .map((c) => cardLine(c, `due ${fmtDateTime(c.due_at)}`));

  type ItemCard = TitleCols & { number: number; archived_at: string | null; done_at: string | null; boards: { code: string; archived_at: string | null } | null };
  const tasks: Line[] = [];
  for (const i of items ?? []) {
    const c = (i.checklists as unknown as { cards: ItemCard | null } | null)?.cards;
    if (!c || c.archived_at || c.done_at || !c.boards || c.boards.archived_at || !i.due_at) continue;
    const late = new Date(i.due_at).getTime() < t;
    tasks.push({ code: cardCode(c.boards.code, c.number), title: i.text, href: link(c.boards.code, c.number), note: `${late ? "was due" : "due"} ${fmtDateTime(i.due_at)}` });
  }

  const unread: Line[] = [];
  for (const n of notes ?? []) {
    const d = (n.data ?? {}) as Record<string, unknown>;
    const code = typeof d.code === "string" ? d.code : "";
    const num = typeof d.number === "number" ? d.number : undefined;
    const by = name(n.actor as unknown as { name: string; email: string } | null);
    const what =
      n.kind === "card_member" ? `${by} added you to the card`
      : n.kind === "comment" ? `${by} commented${typeof d.excerpt === "string" ? `: "${d.excerpt}"` : ""}`
      : n.kind === "checklist_assign" ? `${by} assigned you${typeof d.item === "string" ? ` "${d.item}"` : " a checklist item"}`
      : n.kind === "board_member" ? `${by} added you to this board`
      : n.kind === "due_soon" ? `due ${typeof d.due === "string" ? fmtDateTime(d.due) : "soon"}`
      : n.kind === "automation_failed" ? "an automation rule could not run"
      : "new activity";
    unread.push({
      code: code && num ? cardCode(code, num) : code,
      title: typeof d.title === "string" ? d.title : typeof d.board === "string" ? d.board : "",
      href: code ? link(code, num) : appUrl,
      note: what,
    });
  }

  // Managers (admins: every board): the day-12 warning and yesterday's finished cards.
  let boardIds: string[] = [];
  if (who.is_owner) {
    const { data } = await admin.from("boards").select("id").is("archived_at", null);
    boardIds = (data ?? []).map((b) => b.id);
  } else {
    const { data } = await admin.from("board_members").select("board_id").eq("user_id", who.id).eq("role", "manager");
    boardIds = (data ?? []).map((b) => b.board_id);
  }
  const expiring: Line[] = [];
  const finished: Line[] = [];
  if (boardIds.length) {
    type Managed = TitleCols & { number: number; expires_at: string | null; done_at: string | null; expiry_reason: string | null; keep_count: number; boards: { code: string } | null };
    const cols = "number, title_a, title_b, title_c, title_chosen, expires_at, done_at, expiry_reason, keep_count, boards(code)";
    const [{ data: soonGone }, { data: done }] = await Promise.all([
      admin.from("cards").select(cols).in("board_id", boardIds).gt("expires_at", now.toISOString()).lte("expires_at", iso(t + 72 * HOUR)).order("expires_at").limit(100),
      admin.from("cards").select(cols).in("board_id", boardIds).gte("done_at", since).in("expiry_reason", ["complete", "done"]).order("done_at").limit(100),
    ]);
    for (const c of (soonGone ?? []) as unknown as Managed[]) {
      if (!c.boards) continue;
      const days = Math.max(1, Math.ceil((new Date(c.expires_at!).getTime() - t) / (24 * HOUR)));
      expiring.push({ code: cardCode(c.boards.code, c.number), title: titleOf(c), href: link(c.boards.code, c.number),
        note: `deleted in ${days} day${days === 1 ? "" : "s"} (${fmtDateTime(c.expires_at)}). Download its ZIP${c.keep_count < 2 ? " or Keep it" : ""} first if needed` });
    }
    for (const c of (done ?? []) as unknown as Managed[]) {
      if (!c.boards) continue;
      finished.push({ code: cardCode(c.boards.code, c.number), title: titleOf(c), href: link(c.boards.code, c.number), note: `finished ${fmtDateTime(c.done_at)}` });
    }
  }

  const sections = [
    section("Overdue", overdue),
    section("Due in the next 24 hours", soon),
    section("Your checklist items", tasks),
    section("Deleted by the 15-day rule within 3 days", expiring),
    section("Unread notifications from the last 24 hours", unread),
    section("Finished in the last 24 hours", finished),
  ].filter((s) => s.lines.length);

  const counts = [
    overdue.length ? `${overdue.length} overdue` : "",
    soon.length ? `${soon.length} due soon` : "",
    expiring.length ? `${expiring.length} to be deleted soon` : "",
  ].filter(Boolean);
  const subject = `Rohtrello today: ${counts.length ? counts.join(", ") : sections.length ? "your daily digest" : "all clear"}`;
  return { empty: sections.length === 0, subject, ...render(who, sections, appUrl, now) };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function render(who: Person, sections: Section[], appUrl: string, now: Date): { html: string; text: string } {
  const day = LONG_DATE.format(now);
  const hello = `Hello ${who.name || who.email},`;
  const intro = sections.length ? `Here is what needs you today, ${day}.` : `Nothing needs you today, ${day}. All clear.`;
  const settings = `${appUrl}/settings?tab=notifications`;

  const text = [hello, "", intro, ""];
  for (const s of sections) {
    text.push(s.title.toUpperCase());
    for (const l of s.lines) text.push(`- ${l.code ? `${l.code} ` : ""}${l.title}: ${l.note}`, `  ${l.href}`);
    if (s.more) text.push(`- and ${s.more} more`);
    text.push("");
  }
  text.push(`Open Rohtrello: ${appUrl}/boards`, `Turn this email off: ${settings}`);

  const font = "font-family:Onest,Segoe UI,Helvetica,Arial,sans-serif";
  const rows = sections.map((s) => `
    <tr><td style="padding:22px 28px 6px;${font};font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#6b6475">${esc(s.title)}</td></tr>
    ${s.lines.map((l) => `
    <tr><td style="padding:6px 28px">
      <a href="${esc(l.href)}" style="display:block;padding:12px 14px;border:1px solid #e7e1d6;border-radius:10px;text-decoration:none;color:#1b1722;${font}">
        ${l.code ? `<span style="font-family:ui-monospace,Consolas,monospace;font-size:12px;color:#6b6475">${esc(l.code)}</span>&nbsp; ` : ""}<b style="font-size:15px;color:#1b1722">${esc(l.title)}</b>
        <span style="display:block;margin-top:3px;font-size:13px;color:#6b6475">${esc(l.note)}</span>
      </a>
    </td></tr>`).join("")}
    ${s.more ? `<tr><td style="padding:4px 28px;${font};font-size:13px;color:#6b6475">and ${s.more} more</td></tr>` : ""}`).join("");

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Rohtrello</title></head>
<body style="margin:0;padding:24px 12px;background:#f4f1ea">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e7e1d6">
  <tr><td style="padding:20px 28px;background:#1b1722;border-radius:16px 16px 0 0">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="padding-right:14px;vertical-align:middle"><img src="cid:${EMAIL_LOGO_CID}" width="40" height="40" alt="RohTre Media" style="display:block;width:40px;height:40px;border:0"></td>
      <td style="vertical-align:middle;${font};color:#ffffff">
        <div style="font-size:18px;font-weight:700;line-height:1.2">Rohtrello <span style="font-weight:400;color:#c9c1b4">daily digest</span></div>
        <div style="margin-top:2px;font-size:12px;color:#c9c1b4">RohTre Media</div>
      </td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:24px 28px 0;${font};font-size:15px;line-height:1.5;color:#1b1722">${esc(hello)}<br>${esc(intro)}</td></tr>
  ${rows}
  <tr><td style="padding:24px 28px 8px"><a href="${esc(appUrl)}/boards" style="display:inline-block;padding:11px 18px;border-radius:10px;background:#e11d2a;color:#ffffff;text-decoration:none;${font};font-size:14px;font-weight:700">Open Rohtrello</a></td></tr>
  <tr><td style="padding:16px 28px 24px;${font};font-size:12px;line-height:1.5;color:#8a8392">You get this email once a day when something needs you. <a href="${esc(settings)}" style="color:#6b6475">Turn it off in Settings</a>.</td></tr>
</table>
</body></html>`;
  return { html, text: text.join("\n") };
}

/** Sends one email through Resend. The key is never part of an error message. */
export async function sendEmail(to: string, subject: string, html: string, text: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await emailReady())) return { ok: false, error: "Email is not connected yet (Admin > Integrations > Resend, or RESEND_API_KEY and DIGEST_FROM on the server)." };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${await integrationKey("resend")}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: await integrationOption("resend", "from"), to: [to], subject, html, text,
        // The header logo travels inside the email (inline, cid:), so it shows without a public image URL.
        attachments: [{ filename: "rohtremedia.png", content: EMAIL_LOGO_PNG_BASE64, content_id: EMAIL_LOGO_CID }],
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    if (res.ok) return { ok: true };
    const why =
      res.status === 401 || res.status === 403 ? "the email service refused the key, or the sender domain is not verified in Resend"
      : res.status === 422 ? "the email service refused the message (check DIGEST_FROM and the verified domain)"
      : res.status === 429 ? "the email service limit was reached; it tries again tomorrow"
      : `the email service answered ${res.status}`;
    return { ok: false, error: `Could not send: ${why}.` };
  } catch {
    return { ok: false, error: "Could not reach the email service." };
  }
}

/**
 * The daily run. `onlyUser` with `sendEmpty` is the "send me a test digest"
 * button: it ignores the on/off switch and the once-a-day mark and does not
 * set it, so the real digest still goes out.
 */
export async function runDigest(opts: { appUrl: string; force?: boolean; onlyUser?: string; sendEmpty?: boolean }) {
  const admin = supabaseAdmin();
  const today = istToday();
  const result = { sent: 0, nothing_to_report: 0, already_sent_today: 0, failed: 0, errors: [] as string[] };
  let q = admin.from("profiles").select("id, email, name, is_owner, digest_email, digest_sent_on").is("suspended_at", null);
  q = opts.onlyUser ? q.eq("id", opts.onlyUser) : q.eq("digest_email", true);
  const { data: people, error } = await q;
  if (error) { result.errors.push("Could not read the people list."); return result; }

  for (const p of people ?? []) {
    if (!p.email) continue;
    const test = Boolean(opts.onlyUser);
    if (!test && !opts.force && p.digest_sent_on === today) { result.already_sent_today++; continue; }
    const d = await buildDigest(admin, p, opts.appUrl);
    if (d.empty && !opts.sendEmpty) { result.nothing_to_report++; continue; }
    const r = await sendEmail(p.email, test ? `[Test] ${d.subject}` : d.subject, d.html, d.text);
    if (!r.ok) { result.failed++; if (!result.errors.includes(r.error)) result.errors.push(r.error); continue; }
    result.sent++;
    if (!test) await admin.from("profiles").update({ digest_sent_on: today }).eq("id", p.id);
    await new Promise((ok) => setTimeout(ok, 600)); // stay well under the email service's rate limit
  }
  return result;
}
