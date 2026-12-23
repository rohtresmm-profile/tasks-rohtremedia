"use server";

// Admin > Developers (Phase 7): API keys and webhooks. Every action re-checks
// the admin, writes the audit log and sends the admin back with ?ok= / ?error=.
// The tables are server-only (no row-level policies), so writes use the
// secret key after requireAdmin().
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, showOnce } from "@/lib/admin-tools";
import { WEBHOOK_EVENTS } from "@/lib/api/events";
import { hashKey, newApiKey, newWebhookSecret, UUID_RE } from "@/lib/api/server";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

const BACK = "/admin/developers";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
function go(key: "ok" | "error", msg: string, hash = ""): never {
  redirect(`${BACK}?${hash ? `tab=${hash}&` : ""}${key}=${encodeURIComponent(msg)}`);
}
const boardsFrom = (f: FormData) => {
  const ids = f.getAll("boards").map(String).filter((v) => UUID_RE.test(v));
  return ids.length ? ids : null; // none ticked: every board
};

// ================================================================ API keys
export async function createApiKey(formData: FormData) {
  const me = await requireAdmin();
  const name = text(formData, "name");
  const scope = text(formData, "scope") === "write" ? "write" : "read";
  if (name.length < 1 || name.length > 60) go("error", "Give the key a name of 1 to 60 characters.", "keys");
  const key = newApiKey();
  const boards = boardsFrom(formData);
  const { error } = await supabaseAdmin().from("api_keys").insert({
    name, scope, board_ids: boards, owner_id: me.id, key_hash: hashKey(key), prefix: key.slice(0, 12),
  });
  if (error) go("error", "Could not make the key. Please try again.", "keys");
  await audit(me, "api_key.create", name, { scope, boards: boards ?? "all" });
  await showOnce({ kind: "apikey", who: name, email: "", value: key });
  revalidatePath(BACK);
  go("ok", `API key "${name}" made. Copy it now: it is shown only once.`, "keys");
}

export async function revokeApiKey(formData: FormData) {
  const me = await requireAdmin();
  const id = text(formData, "id");
  if (!UUID_RE.test(id)) go("error", "Unknown key.", "keys");
  const { data } = await supabaseAdmin().from("api_keys").update({ revoked_at: new Date().toISOString() })
    .eq("id", id).is("revoked_at", null).select("name").maybeSingle();
  if (!data) go("error", "That key is already revoked.", "keys");
  await audit(me, "api_key.revoke", data.name);
  revalidatePath(BACK);
  go("ok", `API key "${data.name}" revoked. It stops working at once.`, "keys");
}

// ================================================================ webhooks
export async function createWebhook(formData: FormData) {
  const me = await requireAdmin();
  const name = text(formData, "name");
  const url = text(formData, "url");
  const events = formData.getAll("events").map(String).filter((e) => WEBHOOK_EVENTS.some(([v]) => v === e));
  if (name.length < 1 || name.length > 60) go("error", "Give the webhook a name of 1 to 60 characters.", "webhooks");
  let ok = false;
  try { const u = new URL(url); ok = u.protocol === "https:" && u.hostname.includes(".") && url.length <= 500; } catch {}
  if (!ok) go("error", "The address must be a full https:// link (your n8n webhook URL, for example).", "webhooks");
  if (url.includes("#")) go("error", "That address has a # part, which is never sent, so the calls would go to the wrong place. On webhook.site, copy \"Your unique URL\" (https://webhook.site/<id>), not the page address.", "webhooks");
  if (!events.length) go("error", "Tick at least one event.", "webhooks");
  const secret = newWebhookSecret();
  const boards = boardsFrom(formData);
  const { error } = await supabaseAdmin().from("webhooks").insert({ name, url, secret, events, board_ids: boards, created_by: me.id });
  if (error) go("error", "Could not add the webhook. Please try again.", "webhooks");
  await audit(me, "webhook.create", name, { url, events, boards: boards ?? "all" });
  await showOnce({ kind: "webhook", who: name, email: "", value: secret });
  revalidatePath(BACK);
  go("ok", `Webhook "${name}" added. Copy its signing secret now: it is shown only once.`, "webhooks");
}

async function hook(formData: FormData) {
  const id = text(formData, "id");
  if (!UUID_RE.test(id)) go("error", "Unknown webhook.", "webhooks");
  const { data } = await supabaseAdmin().from("webhooks").select("id, name, active").eq("id", id).eq("format", "rohtrello").maybeSingle();
  if (!data) go("error", "That webhook is gone.", "webhooks");
  return data;
}

export async function toggleWebhook(formData: FormData) {
  const me = await requireAdmin();
  const h = await hook(formData);
  await supabaseAdmin().from("webhooks").update({ active: !h.active }).eq("id", h.id);
  await audit(me, h.active ? "webhook.off" : "webhook.on", h.name);
  revalidatePath(BACK);
  go("ok", `Webhook "${h.name}" switched ${h.active ? "off" : "on"}.`, "webhooks");
}

export async function deleteWebhook(formData: FormData) {
  const me = await requireAdmin();
  const h = await hook(formData);
  await supabaseAdmin().from("webhooks").delete().eq("id", h.id);
  await audit(me, "webhook.delete", h.name);
  revalidatePath(BACK);
  go("ok", `Webhook "${h.name}" deleted, with its delivery log.`, "webhooks");
}

export async function testWebhook(formData: FormData) {
  const me = await requireAdmin();
  const h = await hook(formData);
  if (!h.active) go("error", `Switch "${h.name}" on first.`, "webhooks");
  const { error } = await supabaseAdmin().rpc("webhook_test", { p_hook: h.id });
  if (error) go("error", "Could not send the test event.", "webhooks");
  await audit(me, "webhook.test", h.name);
  revalidatePath(BACK);
  go("ok", `Test event sent to "${h.name}". Its result shows in the delivery log within a minute.`, "deliveries");
}

export async function retryDelivery(formData: FormData) {
  const me = await requireAdmin();
  const id = text(formData, "id");
  if (!UUID_RE.test(id)) go("error", "Unknown delivery.", "deliveries");
  const { error } = await supabaseAdmin().rpc("webhook_retry", { p_delivery: id });
  if (error) go("error", "Could not send it again.", "deliveries");
  await audit(me, "webhook.retry", id);
  revalidatePath(BACK);
  go("ok", "Sent again. The result shows within a minute.", "deliveries");
}
