// GET  /api/v1/webhooks: webhooks (without secrets).
// POST /api/v1/webhooks: { "name", "url" (https), "events": [...], "board_ids"?: [...] }. Write key.
//   Answers with the signing secret once. Like Trello's /webhooks, so a flow can register itself.
import { WEBHOOK_EVENTS } from "@/lib/api/events";
import { ApiError, apiAuth, handle, HOOK_FIELDS, idempotent, keyAllows, newWebhookSecret, ok, readBody, text, UUID_RE } from "@/lib/api/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    const { data } = await supabaseAdmin().from("webhooks").select(HOOK_FIELDS).eq("format", "rohtrello").order("created_at"); // board Discord hooks (Power-Ups) are not API webhooks
    // a key limited to some boards only sees webhooks limited to those boards
    const hooks = (data ?? []).filter((h) => !key.boardIds || (h.board_ids ?? []).length > 0 && (h.board_ids ?? []).every((b) => keyAllows(key, b)));
    return ok({ webhooks: hooks });
  });
}

export function POST(request: Request) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    return idempotent(request, key, async () => {
      const body = await readBody(request);
      const name = text(body, "name", 60)!;
      const url = text(body, "url", 500)!;
      let good = false;
      try { const u = new URL(url); good = u.protocol === "https:" && u.hostname.includes(".") && !url.includes("#"); } catch {}
      if (!good) throw new ApiError(400, "invalid", "url must be a full https:// address without a # part.");
      const all = WEBHOOK_EVENTS.map(([e]) => e as string);
      const events = body.events;
      if (!Array.isArray(events) || !events.length || events.some((e) => !all.includes(String(e)))) throw new ApiError(400, "invalid", `events must be a list from: ${all.join(", ")}.`);
      let boards: string[] | null = null;
      if (body.board_ids !== undefined && body.board_ids !== null) {
        if (!Array.isArray(body.board_ids) || body.board_ids.some((b) => typeof b !== "string" || !UUID_RE.test(b))) throw new ApiError(400, "invalid", "board_ids must be a list of board ids.");
        boards = (body.board_ids as string[]).map((b) => b.toLowerCase());
      }
      if (key.boardIds && (!boards?.length || boards.some((b) => !keyAllows(key, b)))) throw new ApiError(403, "forbidden", "This key is limited to some boards: give board_ids inside them.");
      const secret = newWebhookSecret();
      const { data, error } = await supabaseAdmin().from("webhooks")
        .insert({ name, url, secret, events: [...new Set(events.map(String))], board_ids: boards, created_by: key.ownerId }).select(HOOK_FIELDS).single();
      if (error) throw new ApiError(400, "invalid", "Could not add the webhook. Check the fields.");
      return { status: 201, body: { webhook: data, secret, note: "Store the secret now: it is not shown again." } };
    });
  });
}
