// Admin > Developers (Phase 7): API keys, webhooks, their delivery log, and
// the IDs n8n needs. Laid out like OpenRouter's keys page (2026-12-17): a
// switcher, then one table at a time with its "New" button opening a popup. Server-only tables, read with the secret key after
// requireAdmin().
import { Flash } from "@/components/brand";
import { CopyId } from "@/components/admin/copy-id";
import { SecretBox } from "@/components/admin/secret-box";
import { FormDialog } from "@/components/admin/form-dialog";
import { IconChevron, IconPlus } from "@/components/icons";
import { WEBHOOK_EVENTS } from "@/lib/api/events";
import { API_RATE_PER_MINUTE } from "@/lib/api/server";
import { requireAdmin } from "@/lib/auth";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createApiKey, createWebhook, deleteWebhook, retryDelivery, revokeApiKey, testWebhook, toggleWebhook } from "./actions";
import { Button } from "@/components/ui/core/button";
import { Group } from "@/components/ui/core/setting";
import { Submit } from "@/components/ui/core/submit";
import { Tabs } from "@/components/ui/core/tabs";

export const metadata = { title: "Developers · Admin" };
type Search = Promise<Record<string, string | string[] | undefined>>;

const EVENT_NAME = Object.fromEntries(WEBHOOK_EVENTS) as Record<string, string>;
const STATUS: Record<string, [string, string | undefined]> = {
  ok: ["Delivered", "ok"],
  failed: ["Failed", "bad"],
  pending: ["Waiting to retry", "soon"],
  sending: ["Sending", "wait"],
};

export default async function Developers({ searchParams }: { searchParams: Search }) {
  await requireAdmin();
  const sp = await searchParams;
  const db = supabaseAdmin();
  const [{ data: keys }, { data: hooks }, { data: deliveries }, { data: boards }, { data: lists }, { data: people }] = await Promise.all([
    db.from("api_keys").select("id, name, prefix, scope, board_ids, owner_id, created_at, last_used_at, revoked_at").order("created_at", { ascending: false }),
    db.from("webhooks").select("id, name, url, events, board_ids, active, created_at, last_status, last_at").eq("format", "rohtrello").order("created_at"),
    db.from("webhook_deliveries").select("id, webhook_id, event, payload, status, attempts, response_code, last_error, created_at, next_try_at, webhooks!inner(format)").eq("webhooks.format", "rohtrello")
      .order("created_at", { ascending: false }).limit(50),
    db.from("boards").select("id, code, name, archived_at").order("name"),
    db.from("lists").select("id, board_id, name, kind, position").is("archived_at", null).order("position"),
    db.from("profiles").select("id, name, email").eq("is_owner", true),
  ]);
  const boardName = new Map((boards ?? []).map((b) => [b.id, `${b.name} (${b.code})`]));
  const hookName = new Map((hooks ?? []).map((h) => [h.id, h.name]));
  const personName = new Map((people ?? []).map((p) => [p.id, p.name || p.email]));
  const scopeText = (ids: string[] | null) => (ids?.length ? ids.map((id) => boardName.get(id) ?? "deleted board").join(", ") : "All boards");
  const liveKeys = (keys ?? []).filter((k) => !k.revoked_at);
  const oldKeys = (keys ?? []).filter((k) => k.revoked_at);
  const liveBoards = (boards ?? []).filter((b) => !b.archived_at);

  const boardChecks = (
    <fieldset className="ad-ticks">
      <legend>Boards</legend>
      <p className="ui-help">Tick none for every board, now and later.</p>
      <div>
        {liveBoards.map((b) => (
          <label key={b.id}><input type="checkbox" name="boards" value={b.id} /> {b.name} <span className="ad-mono">{b.code}</span></label>
        ))}
      </div>
    </fieldset>
  );

  const TABS = [
    ["keys", "API keys", liveKeys.length],
    ["webhooks", "Webhooks", (hooks ?? []).length],
    ["deliveries", "Delivery log", null],
    ["ids", "IDs for n8n", null],
  ] as const;
  const tab = TABS.some(([k]) => k === sp.tab) ? (sp.tab as string) : "keys";

  return (
    <>
      <Flash ok={typeof sp.ok === "string" ? sp.ok : ""} error={typeof sp.error === "string" ? sp.error : ""} />
      <SecretBox />

      {/* header: what this is, and the docs (OpenRouter keys-page layout, 2026-12-17) */}
      <div className="ad-stack">
        <header className="ad-group-head">
          <div>
            <h2>Developers</h2>
            <p>
              Connect n8n, upload-post and AI agents. An <b>API key</b> lets a bot read and change cards as the admin who made it;
              a <b>webhook</b> tells it the moment something happens. Up to {API_RATE_PER_MINUTE} requests a minute per key.
            </p>
          </div>
          <div className="ad-acts">
            <a href="/developers" target="_blank" rel="noreferrer" className="btn-ai btn-ai-sm btn-ai-box">API documentation ↗</a>
            <Button size="sm" href="/api/v1/openapi.json" target="_blank" rel="noreferrer" prefetch={false}>openapi.json</Button>
          </div>
        </header>

        <div>
          <Tabs label="Developers" value={tab} items={TABS.map(([k, label, n]) => ({ value: k, label, count: n ?? undefined, href: `/admin/developers?tab=${k}` }))} />
        </div>

        {tab === "keys" && (
          <Group id="keys" title="API keys" text="A new key is shown once. Revoke a key the moment it is not needed or might have leaked."
            end={
              <FormDialog label="New key" title="Make an API key" note="The key is shown once, right after you make it." action={createApiKey}>
                <label className="ui-field"><span>Name</span><input className="ui-input" name="name" maxLength={60} required autoComplete="off" placeholder="n8n upload bot" /></label>
                <fieldset className="ad-ticks">
                  <legend>Access</legend>
                  <div>
                    <label><input type="radio" name="scope" value="read" defaultChecked /> Read only</label>
                    <label><input type="radio" name="scope" value="write" /> Read and write (create, change, move cards, upload files)</label>
                  </div>
                </fieldset>
                {boardChecks}
                <div className="ad-form-end"><Submit size="lg" icon={<IconPlus size={16} />}>Make key</Submit></div>
              </FormDialog>
            }>
            <div className="ad-box ad-scroll">
              <table className="ad-table">
                <thead><tr><th>Name</th><th>Key</th><th>Access</th><th>Boards</th><th>Last used</th><th aria-label="Revoke" /></tr></thead>
                <tbody>
                  {!liveKeys.length && <tr><td colSpan={6} className="ad-none">No API keys yet.</td></tr>}
                  {liveKeys.map((k) => (
                    <tr key={k.id}>
                      <td><b>{k.name}</b><small>by {personName.get(k.owner_id) ?? "a former admin"}, {fmtAgo(k.created_at)}</small></td>
                      <td><span className="ad-mono">{k.prefix}…</span></td>
                      <td><span className="ui-tag" data-tone={k.scope === "write" ? "soon" : "ok"}>{k.scope === "write" ? "Read and write" : "Read only"}</span></td>
                      <td data-wrap="">{scopeText(k.board_ids)}</td>
                      <td>{k.last_used_at ? <time dateTime={k.last_used_at} title={fmtDateTime(k.last_used_at)}>{fmtAgo(k.last_used_at)}</time> : "Never"}</td>
                      <td data-end="">
                        <form action={revokeApiKey}><input type="hidden" name="id" value={k.id} /><Submit kind="secondary" size="sm" risky>Revoke</Submit></form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="ad-foot">{liveKeys.length} key{liveKeys.length === 1 ? "" : "s"}{oldKeys.length > 0 && <> · revoked: {oldKeys.map((k) => k.name).join(", ")}</>}</p>
            </div>
          </Group>
        )}

        {tab === "webhooks" && (
          <Group id="webhooks" title="Webhooks" text="Rohtrello calls these https addresses when the ticked events happen. Failed calls are retried after 1, 5 and 30 minutes."
            end={
              <FormDialog label="Add webhook" title="Add a webhook" note="Its signing secret is shown once, right after you add it." action={createWebhook}>
                <label className="ui-field"><span>Name</span><input className="ui-input" name="name" maxLength={60} required autoComplete="off" placeholder="n8n upload-post" /></label>
                <label className="ui-field"><span>Address (https)</span><input className="ui-input" name="url" type="url" maxLength={500} required autoComplete="off" placeholder="https://n8n.example.com/webhook/..." /></label>
                <fieldset className="ad-ticks">
                  <legend>Events</legend>
                  <div>
                    {WEBHOOK_EVENTS.map(([v, label]) => (
                      <label key={v}><input type="checkbox" name="events" value={v} defaultChecked={v === "card.ready_to_publish"} /> {label} <span className="ad-mono">{v}</span></label>
                    ))}
                  </div>
                </fieldset>
                {boardChecks}
                <div className="ad-form-end"><Submit size="lg" icon={<IconPlus size={16} />}>Add webhook</Submit></div>
              </FormDialog>
            }>
            <div className="ad-box ad-scroll">
              <table className="ad-table">
                <thead><tr><th>Name</th><th>Events</th><th>Last result</th><th aria-label="Actions" /></tr></thead>
                <tbody>
                  {!(hooks ?? []).length && <tr><td colSpan={4} className="ad-none">No webhooks yet.</td></tr>}
                  {(hooks ?? []).map((h) => (
                    <tr key={h.id}>
                      <td data-wrap="">
                        <b>{h.name}</b> {!h.active && <span className="ui-tag">Off</span>}
                        <small><span className="ad-mono">{h.url}</span></small>
                        <small>{scopeText(h.board_ids)}</small>
                      </td>
                      <td><span className="ad-events">{h.events.map((e) => <span key={e} className="ui-tag" title={EVENT_NAME[e]}>{e}</span>)}</span></td>
                      <td>
                        {h.last_status ? <span className="ui-tag" data-tone={STATUS[h.last_status]?.[1]}>{STATUS[h.last_status]?.[0]}</span> : "Nothing sent yet"}
                        {h.last_at && <small>{fmtAgo(h.last_at)}</small>}
                      </td>
                      <td data-end="">
                        <div className="ad-acts">
                          <form action={testWebhook}><input type="hidden" name="id" value={h.id} /><Submit kind="secondary" size="sm" disabled={!h.active}>Send test</Submit></form>
                          <form action={toggleWebhook}><input type="hidden" name="id" value={h.id} /><Submit kind="secondary" size="sm">{h.active ? "Switch off" : "Switch on"}</Submit></form>
                          <form action={deleteWebhook}><input type="hidden" name="id" value={h.id} /><Submit kind="secondary" size="sm" risky>Delete</Submit></form>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="ad-foot">{(hooks ?? []).length} webhook{(hooks ?? []).length === 1 ? "" : "s"}</p>
            </div>
          </Group>
        )}

        {tab === "deliveries" && (
          <Group id="deliveries" title="Delivery log" text="The latest 50 webhook calls (kept 30 days). Results arrive within a minute.">
            <div className="ad-box ad-scroll">
              <table className="ad-table">
                <thead><tr><th>When</th><th>Webhook</th><th>Event</th><th>Card</th><th>Result</th><th>Tries</th><th aria-label="Retry" /></tr></thead>
                <tbody>
                  {!(deliveries ?? []).length && <tr><td colSpan={7} className="ad-none">Nothing sent yet.</td></tr>}
                  {(deliveries ?? []).map((d) => {
                    const card = (d.payload as { card?: { code?: string } } | null)?.card;
                    const [label, tone] = STATUS[d.status] ?? [d.status, undefined];
                    return (
                      <tr key={d.id}>
                        <td><time dateTime={d.created_at} title={fmtDateTime(d.created_at)}>{fmtAgo(d.created_at)}</time></td>
                        <td>{hookName.get(d.webhook_id) ?? "deleted"}</td>
                        <td><span className="ad-mono">{d.event}</span></td>
                        <td><span className="ad-mono">{card?.code ?? "—"}</span></td>
                        <td data-wrap="">
                          <span className="ui-tag" data-tone={tone}>{label}</span>
                          {(d.response_code || d.last_error) && <small>{d.response_code ? `HTTP ${d.response_code}` : ""}{d.response_code && d.last_error ? " · " : ""}{d.last_error ?? ""}</small>}
                          {d.status === "pending" && <small>next try {fmtDateTime(d.next_try_at)}</small>}
                        </td>
                        <td>{d.attempts}</td>
                        <td data-end="">
                          {d.status === "failed" && <form action={retryDelivery}><input type="hidden" name="id" value={d.id} /><Submit kind="secondary" size="sm">Try again</Submit></form>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="ad-foot">{(deliveries ?? []).length} call{(deliveries ?? []).length === 1 ? "" : "s"}</p>
            </div>
          </Group>
        )}

        {tab === "ids" && (
          <Group id="ids" title="IDs for n8n" text={<>Every board, list and card has a permanent ID that never changes when things are renamed or moved. Cards also accept their code, like TFV-042. <b>Board JSON</b> opens the whole board as data.</>}>
            {!liveBoards.length && <div className="ad-box"><p className="ad-none">No boards yet.</p></div>}
            <div className="ad-ids">
              {liveBoards.map((b, i) => {
                const boardLists = (lists ?? []).filter((l) => l.board_id === b.id);
                return (
                  <details key={b.id} className="ad-box" open={liveBoards.length === 1 && i === 0}>
                    <summary>
                      <IconChevron size={16} />
                      <b>{b.name}</b> <span className="ad-mono">{b.code}</span>
                      <span>{boardLists.length} lists</span>
                      <span className="ad-acts">
                        <span className="ad-mono">{b.id}</span>
                        <Button size="sm" href={`/b/${b.code}.json`} target="_blank" rel="noreferrer" prefetch={false}>Board JSON</Button>
                        <CopyId value={b.id} />
                      </span>
                    </summary>
                    <ul>
                      {boardLists.map((l) => (
                        <li key={l.id}>
                          <b>{l.name}</b>{l.kind !== "normal" && <span>{l.kind === "ready" ? "Ready to publish" : "Done"}</span>}
                          <span className="ad-acts"><span className="ad-mono">{l.id}</span><CopyId value={l.id} /></span>
                        </li>
                      ))}
                    </ul>
                  </details>
                );
              })}
            </div>
          </Group>
        )}
      </div>
    </>
  );
}
