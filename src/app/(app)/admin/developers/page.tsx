// Admin > Developers (Phase 7): API keys, webhooks, their delivery log, and
// the IDs n8n needs. Laid out like OpenRouter's keys page (2026-12-17): a
// switcher, then one table at a time with its "New" button opening a popup. Server-only tables, read with the secret key after
// requireAdmin().
import { Flash } from "@/components/brand";
import { CopyId } from "@/components/admin/copy-id";
import { SecretBox } from "@/components/admin/secret-box";
import Link from "next/link";
import { FormDialog } from "@/components/admin/form-dialog";
import { IconChevron, IconPlus } from "@/components/icons";
import { WEBHOOK_EVENTS } from "@/lib/api/events";
import { API_RATE_PER_MINUTE } from "@/lib/api/server";
import { requireAdmin } from "@/lib/auth";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createApiKey, createWebhook, deleteWebhook, retryDelivery, revokeApiKey, testWebhook, toggleWebhook } from "./actions";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata = { title: "Developers · Admin" };
type Search = Promise<Record<string, string | string[] | undefined>>;

const EVENT_NAME = Object.fromEntries(WEBHOOK_EVENTS) as Record<string, string>;
const STATUS: Record<string, [string, string]> = {
  ok: ["Delivered", "status status-ok"],
  failed: ["Failed", "status status-bad"],
  pending: ["Waiting to retry", "status status-wait"],
  sending: ["Sending", "status status-wait"],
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
    <fieldset className="field dev-checks dev-boards">
      <legend>Boards</legend>
      <p className="field-hint">Tick none for every board, now and later.</p>
      {liveBoards.map((b) => (
        <label key={b.id} className="dev-check"><input type="checkbox" name="boards" value={b.id} /> {b.name} <span className="mono-sm">{b.code}</span></label>
      ))}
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
      <header className="dv-head">
        <div>
          <h2>Developers</h2>
          <p>
            Connect n8n, upload-post and AI agents. An <b>API key</b> lets a bot read and change cards as the admin who made it;
            a <b>webhook</b> tells it the moment something happens. Up to {API_RATE_PER_MINUTE} requests a minute per key.
          </p>
        </div>
        <div className="dv-links">
          <a href="/developers" target="_blank" rel="noreferrer" className="btn-ai btn-ai-sm btn-ai-box">API documentation ↗</a>
          <a href="/api/v1/openapi.json" target="_blank" rel="noreferrer" className="btn btn-light btn-sm">openapi.json</a>
        </div>
      </header>

      <nav className="seg dv-tabs" aria-label="Developers">
        {TABS.map(([k, label, n]) => (
          <Link key={k} href={`/admin/developers?tab=${k}`} className={tab === k ? "is-on" : ""} aria-current={tab === k ? "page" : undefined} scroll={false}>
            {label}{n !== null && <span className="dv-n">{n}</span>}
          </Link>
        ))}
      </nav>

      {tab === "keys" && (
        <section className="dv-sec" id="keys">
          <div className="dv-sec-head">
            <div>
              <h3>API keys</h3>
              <p>A new key is shown once. Revoke a key the moment it is not needed or might have leaked.</p>
            </div>
            <FormDialog label="New key" title="Make an API key" note="The key is shown once, right after you make it.">
              <form action={createApiKey} className="form dev-form">
                <label className="field"><span>Name</span><input name="name" maxLength={60} required autoComplete="off" placeholder="n8n upload bot" /></label>
                <fieldset className="field dev-checks">
                  <legend>Access</legend>
                  <label className="dev-check"><input type="radio" name="scope" value="read" defaultChecked /> Read only</label>
                  <label className="dev-check"><input type="radio" name="scope" value="write" /> Read and write (create, change, move cards, upload files)</label>
                </fieldset>
                {boardChecks}
                <div className="form-actions"><SubmitButton className="btn btn-primary"><IconPlus size={16} /> Make key</SubmitButton></div>
              </form>
            </FormDialog>
          </div>
          <div className="dv-card">
            <table className="table">
              <thead><tr><th>Name</th><th>Key</th><th>Access</th><th>Boards</th><th>Last used</th><th aria-label="Revoke" /></tr></thead>
              <tbody>
                {!liveKeys.length && <tr><td colSpan={6} className="table-empty">No API keys yet.</td></tr>}
                {liveKeys.map((k) => (
                  <tr key={k.id}>
                    <td><strong>{k.name}</strong><div className="muted-sm">by {personName.get(k.owner_id) ?? "a former admin"}, {fmtAgo(k.created_at)}</div></td>
                    <td className="mono-sm">{k.prefix}…</td>
                    <td>{k.scope === "write" ? <span className="status status-wait">Read and write</span> : <span className="status status-ok">Read only</span>}</td>
                    <td className="cell-text dev-wrap">{scopeText(k.board_ids)}</td>
                    <td className="cell-text">{k.last_used_at ? <time dateTime={k.last_used_at} title={fmtDateTime(k.last_used_at)}>{fmtAgo(k.last_used_at)}</time> : "Never"}</td>
                    <td className="cell-actions">
                      <form action={revokeApiKey}><input type="hidden" name="id" value={k.id} /><SubmitButton className="btn btn-light btn-sm">Revoke</SubmitButton></form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="dv-foot">{liveKeys.length} key{liveKeys.length === 1 ? "" : "s"}{oldKeys.length > 0 && <> · revoked: {oldKeys.map((k) => k.name).join(", ")}</>}</p>
          </div>
        </section>
      )}

      {tab === "webhooks" && (
        <section className="dv-sec" id="webhooks">
          <div className="dv-sec-head">
            <div>
              <h3>Webhooks</h3>
              <p>Rohtrello calls these https addresses when the ticked events happen. Failed calls are retried after 1, 5 and 30 minutes.</p>
            </div>
            <FormDialog label="Add webhook" title="Add a webhook" note="Its signing secret is shown once, right after you add it.">
              <form action={createWebhook} className="form dev-form">
                <label className="field"><span>Name</span><input name="name" maxLength={60} required autoComplete="off" placeholder="n8n upload-post" /></label>
                <label className="field"><span>Address (https)</span><input name="url" type="url" maxLength={500} required autoComplete="off" placeholder="https://n8n.example.com/webhook/..." /></label>
                <fieldset className="field dev-checks dev-events">
                  <legend>Events</legend>
                  {WEBHOOK_EVENTS.map(([v, label]) => (
                    <label key={v} className="dev-check"><input type="checkbox" name="events" value={v} defaultChecked={v === "card.ready_to_publish"} /> {label} <span className="mono-sm">{v}</span></label>
                  ))}
                </fieldset>
                {boardChecks}
                <div className="form-actions"><SubmitButton className="btn btn-primary"><IconPlus size={16} /> Add webhook</SubmitButton></div>
              </form>
            </FormDialog>
          </div>
          <div className="dv-card">
            <table className="table">
              <thead><tr><th>Name</th><th>Events</th><th>Last result</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {!(hooks ?? []).length && <tr><td colSpan={4} className="table-empty">No webhooks yet.</td></tr>}
                {(hooks ?? []).map((h) => (
                  <tr key={h.id}>
                    <td className="dev-wrap">
                      <strong>{h.name}</strong> {!h.active && <span className="status">Off</span>}
                      <div className="mono-sm dev-url">{h.url}</div>
                      <div className="muted-sm">{scopeText(h.board_ids)}</div>
                    </td>
                    <td className="cell-text dev-wrap">{h.events.map((e) => <span key={e} className="dev-event" title={EVENT_NAME[e]}>{e}</span>)}</td>
                    <td className="cell-text">
                      {h.last_status ? <span className={STATUS[h.last_status]?.[1]}>{STATUS[h.last_status]?.[0]}</span> : <span className="muted-sm">Nothing sent yet</span>}
                      {h.last_at && <div className="muted-sm">{fmtAgo(h.last_at)}</div>}
                    </td>
                    <td className="cell-actions">
                      <div className="dev-actions">
                        <form action={testWebhook}><input type="hidden" name="id" value={h.id} /><SubmitButton className="btn btn-light btn-sm" disabled={!h.active}>Send test</SubmitButton></form>
                        <form action={toggleWebhook}><input type="hidden" name="id" value={h.id} /><SubmitButton className="btn btn-light btn-sm">{h.active ? "Switch off" : "Switch on"}</SubmitButton></form>
                        <form action={deleteWebhook}><input type="hidden" name="id" value={h.id} /><SubmitButton className="btn btn-light btn-sm dev-danger">Delete</SubmitButton></form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="dv-foot">{(hooks ?? []).length} webhook{(hooks ?? []).length === 1 ? "" : "s"}</p>
          </div>
        </section>
      )}

      {tab === "deliveries" && (
        <section className="dv-sec" id="deliveries">
          <div className="dv-sec-head">
            <div>
              <h3>Delivery log</h3>
              <p>The latest 50 webhook calls (kept 30 days). Results arrive within a minute.</p>
            </div>
          </div>
          <div className="dv-card">
            <table className="table">
              <thead><tr><th>When</th><th>Webhook</th><th>Event</th><th>Card</th><th>Result</th><th>Tries</th><th aria-label="Retry" /></tr></thead>
              <tbody>
              {!(deliveries ?? []).length && <tr><td colSpan={7} className="table-empty">Nothing sent yet.</td></tr>}
              {(deliveries ?? []).map((d) => {
                const card = (d.payload as { card?: { code?: string } } | null)?.card;
                const [label, cls] = STATUS[d.status] ?? [d.status, "status"];
                return (
                  <tr key={d.id}>
                    <td className="cell-text"><time dateTime={d.created_at} title={fmtDateTime(d.created_at)}>{fmtAgo(d.created_at)}</time></td>
                    <td className="cell-text">{hookName.get(d.webhook_id) ?? "deleted"}</td>
                    <td className="mono-sm">{d.event}</td>
                    <td className="mono-sm">{card?.code ?? "—"}</td>
                    <td className="cell-text dev-wrap">
                      <span className={cls}>{label}</span>
                      {(d.response_code || d.last_error) && <div className="muted-sm">{d.response_code ? `HTTP ${d.response_code}` : ""}{d.response_code && d.last_error ? " · " : ""}{d.last_error ?? ""}</div>}
                      {d.status === "pending" && <div className="muted-sm">next try {fmtDateTime(d.next_try_at)}</div>}
                    </td>
                    <td className="cell-text">{d.attempts}</td>
                    <td className="cell-actions">
                      {d.status === "failed" && <form action={retryDelivery}><input type="hidden" name="id" value={d.id} /><SubmitButton className="btn btn-light btn-sm">Try again</SubmitButton></form>}
                    </td>
                  </tr>
                );
              })}
              </tbody>
            </table>
            <p className="dv-foot">{(deliveries ?? []).length} call{(deliveries ?? []).length === 1 ? "" : "s"}</p>
          </div>
        </section>
      )}

      {tab === "ids" && (
        <section className="dv-sec" id="ids">
          <div className="dv-sec-head">
            <div>
              <h3>IDs for n8n</h3>
              <p>Every board, list and card has a permanent ID that never changes when things are renamed or moved. Cards also accept their code, like TFV-042. <b>Board JSON</b> opens the whole board as data.</p>
            </div>
          </div>
          {!liveBoards.length && <div className="dv-card"><p className="table-empty">No boards yet.</p></div>}
          <div className="dev-ids">
            {liveBoards.map((b, i) => {
              const boardLists = (lists ?? []).filter((l) => l.board_id === b.id);
              return (
                <details key={b.id} className="dev-board" open={liveBoards.length === 1 && i === 0}>
                  <summary className="dev-id-row dev-id-board">
                    <span className="dev-chev" aria-hidden="true"><IconChevron size={14} /></span>
                    <strong>{b.name}</strong> <span className="mono-sm">{b.code}</span>
                    <span className="muted-sm">{boardLists.length} lists</span>
                    <span className="dev-id-tools">
                      <span className="mono-sm dev-id dev-id-wide">{b.id}</span>
                      <a href={`/b/${b.code}.json`} target="_blank" rel="noreferrer" className="btn btn-light btn-sm">Board JSON</a>
                      <CopyId value={b.id} />
                    </span>
                  </summary>
                  {boardLists.map((l) => (
                    <div key={l.id} className="dev-id-row">
                      <span>{l.name}{l.kind !== "normal" && <span className="muted-sm"> · {l.kind === "ready" ? "Ready to publish" : "Done"}</span>}</span>
                      <span className="dev-id-tools"><span className="mono-sm dev-id">{l.id}</span><CopyId value={l.id} /></span>
                    </div>
                  ))}
                </details>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
