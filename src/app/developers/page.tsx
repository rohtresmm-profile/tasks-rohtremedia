// /developers: the Rohtrello API documentation (Phase 7B), for n8n, upload-post,
// Python scripts and AI agents. Public (no sign-in) like other platforms' docs:
// it holds no secrets. The reference part is built from the same OpenAPI
// description as /api/v1/openapi.json, so the two never disagree.
import Link from "next/link";
import { headers } from "next/headers";
import { WEBHOOK_EVENTS } from "@/lib/api/events";
import { openApi } from "@/lib/api/openapi";
import { CodeBlock } from "./copy-code";

export const metadata = { title: "API documentation" };

type Schema = { type?: string | string[]; properties?: Record<string, Schema>; required?: string[]; description?: string; enum?: unknown[]; $ref?: string; allOf?: Schema[]; oneOf?: Schema[]; items?: Schema; maxLength?: number; example?: unknown; format?: string; default?: unknown };
type Param = { name: string; in: string; required?: boolean; description?: string; schema?: Schema };
type Op = { tags?: string[]; summary: string; description?: string; parameters?: Param[]; requestBody?: { content: { "application/json": { schema: Schema } } } };

const TAG_ORDER = ["Basics", "Boards", "Cards", "Comments", "Checklists", "Labels and members", "Files"];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function origin() {
  const env = (process.env.APP_URL ?? "").trim().replace(/\/+$/, "");
  if (env) return env;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Flattens a request body schema into rows: name, type, required, note. */
function fields(schema: Schema, all: Record<string, Schema>): { name: string; type: string; required: boolean; note: string }[] {
  const resolve = (s: Schema): Schema => (s.$ref ? all[s.$ref.split("/").pop()!] : s);
  const parts = (schema.allOf ?? [schema]).map(resolve);
  const req = new Set(parts.flatMap((p) => p.required ?? []));
  return parts.flatMap((p) => Object.entries(p.properties ?? {}).map(([name, raw]) => {
    const f = resolve(raw);
    const type = f.enum ? f.enum.map((v) => (v === null ? "null" : `"${v}"`)).join(" | ")
      : f.oneOf ? "\"top\" | \"bottom\" | number"
      : f.type === "array" ? `list of ${(f.items?.type as string) ?? "values"}`
      : Array.isArray(f.type) ? f.type.join(" | ") : (f.type ?? "object");
    const note = [f.description, f.format === "date-time" ? "ISO date and time" : f.format === "uri" ? "a link" : "", f.maxLength ? `up to ${f.maxLength.toLocaleString("en")} characters` : "", f.default !== undefined ? `default ${JSON.stringify(f.default)}` : ""].filter(Boolean).join("; ");
    return { name, type, required: req.has(name), note };
  }));
}

function curlFor(base: string, method: string, path: string, op: Op) {
  const url = base + path.replace("{card}", "TEST-013").replace("{board}", "TEST").replace("{list}", "LIST_ID")
    .replace("{label}", "LABEL_ID").replace("{user}", "USER_ID").replace("{field}", "FIELD_ID").replace("{id}", "ID");
  const lines = [`curl -X ${method.toUpperCase()} "${url}"`, `  -H "Authorization: Bearer $ROHTRELLO_KEY"`];
  if (op.requestBody) lines.push(`  -H "Content-Type: application/json"`, `  -d '${JSON.stringify(EXAMPLES[`${method} ${path}`] ?? {})}'`);
  return lines.join(" \\\n");
}

// Example bodies for the reference (kept short and realistic).
const EXAMPLES: Record<string, unknown> = {
  "post /cards": { list_id: "LIST_ID", title: "Season finale highlights", due_at: "2026-12-20T18:00:00+05:30" },
  "patch /cards/{card}": { title_b: "The ending nobody saw coming", title_chosen: "b", thumbnail_chosen: "a" },
  "post /cards/{card}/move": { list_id: "LIST_ID", position: "top" },
  "post /cards/{card}/published": { youtube_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" },
  "post /cards/{card}/files/upload-url": { slot: "audio", name: "voiceover.mp3", type: "audio/mpeg", bytes: 2483112 },
  "post /cards/{card}/files/confirm": { slot: "audio", key: "KEY_FROM_STEP_1", name: "voiceover.mp3", duration: 312.4 },
  "post /boards/{board}/labels": { name: "Needs review", color: "amber" },
  "post /cards/{card}/comments": { body: "Voice-over uploaded by the TTS bot." },
  "post /cards/{card}/checklists": { title: "Before publishing", items: ["Check captions", "Check end screen"] },
  "post /cards/{card}/checklists/{id}/items": { text: "Add chapters", due_at: "2026-12-18T12:00:00+05:30" },
  "patch /cards/{card}/items/{id}": { done: true },
  "put /cards/{card}/fields/{field}": { value: "OPTION_ID" },
  "post /cards/{card}/links": { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", reference: true },
  "put /cards/{card}/script": { body: "Full script text...", file_name: "script-v3.txt" },
};

export default async function DevelopersPage() {
  const site = await origin();
  const base = `${site}/api/v1`;
  const spec = openApi(site) as unknown as { paths: Record<string, Record<string, Op>>; components: { schemas: Record<string, Schema> } };
  const ops = Object.entries(spec.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, op]) => ({ path, method, op, tag: op.tags?.[0] ?? "Basics" })));
  const byTag = TAG_ORDER.map((tag) => ({ tag, ops: ops.filter((o) => o.tag === tag) })).filter((g) => g.ops.length);

  const guides = [
    ["start", "Quick start"], ["auth", "Keys and access"], ["errors", "Errors and limits"], ["webhooks", "Webhooks"],
    ["n8n", "n8n"], ["python", "Python"], ["agents", "AI agents"], ["upload-post", "upload-post flow"],
  ] as const;

  return (
    <div className="docs">
      <header className="docs-top">
        <Link href="/developers" className="docs-brand">Rohtrello <span>API</span></Link>
        <nav>
          <a href={`${base}/openapi.json`} target="_blank" rel="noreferrer">openapi.json</a>
          <Link href="/admin/developers">API keys</Link>
          <Link href="/boards" className="docs-open">Open Rohtrello</Link>
        </nav>
      </header>

      <div className="docs-body">
        <aside className="docs-nav" aria-label="Contents">
          <p>Guides</p>
          {guides.map(([id, name]) => <a key={id} href={`#${id}`}>{name}</a>)}
          <p>Reference</p>
          {byTag.map((g) => <a key={g.tag} href={`#ref-${slug(g.tag)}`}>{g.tag}</a>)}
        </aside>

        <main className="docs-main">
          <section id="start">
            <h1>Rohtrello API</h1>
            <p className="docs-lead">
              Read and change boards and cards from n8n, upload-post, Python scripts and AI agents, and get a webhook the
              moment something happens. Every change made through the API runs through the same rules as the app
              (the Ready-to-publish check, activity log, notifications, automations).
            </p>
            <dl className="docs-facts">
              <div><dt>Base URL</dt><dd><code>{base}</code></dd></div>
              <div><dt>Format</dt><dd>JSON in, JSON out</dd></div>
              <div><dt>Auth</dt><dd><code>Authorization: Bearer rtk_…</code></dd></div>
              <div><dt>Machine-readable</dt><dd><a href={`${base}/openapi.json`}>OpenAPI 3.1</a></dd></div>
            </dl>
            <ol className="docs-steps">
              <li>An admin makes a key in <Link href="/admin/developers">Admin → Developers</Link> (read only, or read and write; optionally limited to some boards). It is shown once.</li>
              <li>Send it with every request:</li>
            </ol>
            <CodeBlock lang="bash" code={`export ROHTRELLO_KEY=rtk_your_key_here\ncurl "${base}/boards" -H "Authorization: Bearer $ROHTRELLO_KEY"`} />
            <p>Cards can be named by id or by their code (<code>TEST-013</code>), boards by id or code (<code>TEST</code>). IDs never change; copy them from Admin → Developers, a card&apos;s ⋯ menu (<b>Copy card ID</b>) or the board menu → Export.</p>
          </section>

          <section id="auth">
            <h2>Keys and access</h2>
            <ul>
              <li>A key acts as the admin who made it. Its changes appear in Activity under that admin&apos;s name.</li>
              <li><b>Read</b> keys can only use <code>GET</code>. <b>Write</b> keys can also create and change.</li>
              <li>A key limited to some boards cannot see anything else; other boards answer <code>404</code>.</li>
              <li>Revoking a key in Admin → Developers stops it at once. Keys stop working if their admin is suspended.</li>
              <li>Keep keys in your tool&apos;s credential store (n8n credentials, environment variables), never in shared files or chats.</li>
            </ul>
          </section>

          <section id="errors">
            <h2>Errors and limits</h2>
            <CodeBlock lang="json" code={`{ "error": { "code": "not_ready", "message": "Missing: thumbnail B, voice-over" } }`} />
            <table className="docs-table">
              <thead><tr><th>Status</th><th>Code</th><th>Meaning</th></tr></thead>
              <tbody>
                <tr><td>400</td><td>invalid, bad_json</td><td>A field is wrong; the message says which</td></tr>
                <tr><td>401</td><td>unauthorized</td><td>No key, wrong key or revoked key</td></tr>
                <tr><td>403</td><td>forbidden</td><td>A read key tried to write</td></tr>
                <tr><td>404</td><td>not_found</td><td>Not there, or outside the key&apos;s boards</td></tr>
                <tr><td>409</td><td>not_ready</td><td>The card is not complete enough for Ready to publish</td></tr>
                <tr><td>429</td><td>rate_limited</td><td>More than 120 requests in a minute for this key</td></tr>
              </tbody>
            </table>
            <p><b>Safe retries:</b> send an <code>Idempotency-Key</code> header (any unique text) with a <code>POST</code>. Repeating it within 24 hours returns the first answer and changes nothing twice.</p>
            <p><b>File links</b> in answers (<code>url</code>, <code>download_url</code>) are signed and work for about an hour (<code>url_expires_at</code>). Ask again for fresh ones.</p>
          </section>

          <section id="webhooks">
            <h2>Webhooks</h2>
            <p>Rohtrello calls your https address when something happens. Add one in Admin → Developers, pick the events and boards, and copy the signing secret (<code>whsec_…</code>, shown once).</p>
            <table className="docs-table">
              <thead><tr><th>Event</th><th>When</th></tr></thead>
              <tbody>{WEBHOOK_EVENTS.map(([e, d]) => <tr key={e}><td><code>{e}</code></td><td>{d}</td></tr>)}</tbody>
            </table>
            <CodeBlock lang="json" code={`POST https://your-n8n.example.com/webhook/rohtrello
X-Rohtrello-Event: card.ready_to_publish
X-Rohtrello-Delivery: 0f6c…
X-Rohtrello-Timestamp: 1765800000
X-Rohtrello-Signature: sha256=5d41…

{
  "id": "0f6c…", "event": "card.ready_to_publish", "created_at": "2026-12-15T10:00:00Z", "attempt": 1,
  "card": { "id": "…", "code": "TEST-013", "title": "…", "board": { … }, "list": { … }, "path": "/b/TEST?card=13" },
  "data": {}
}`} />
            <ul>
              <li><b>Verify every call:</b> HMAC-SHA256 of <code>&lt;timestamp&gt;.&lt;raw body&gt;</code> with the secret, as hex, must equal the signature header. Refuse timestamps older than 5 minutes.</li>
              <li>Answer with any 2xx within 10 seconds. Otherwise it is retried after 1, 5 and 30 minutes, then marked failed (press <b>Try again</b> in the delivery log).</li>
              <li><code>card.moved</code> carries <code>data.from_list</code> and <code>data.to_list</code>. For everything else on the card, call <code>GET /cards/{"{card.id}"}</code>.</li>
              <li>The address must be public https: an n8n running only on your own computer cannot be reached (use n8n cloud, your server, or a tunnel).</li>
            </ul>
          </section>

          <section id="n8n">
            <h2>n8n</h2>
            <h3>Call the API</h3>
            <ol className="docs-steps">
              <li>Credentials → New → <b>Header Auth</b>. Name: <code>Authorization</code>, Value: <code>Bearer rtk_…</code>.</li>
              <li>Add an <b>HTTP Request</b> node, Authentication: <i>Generic credential type → Header Auth</i>, pick it.</li>
              <li>URL e.g. <code>{base}/cards/{"{{ $json.card.id }}"}</code>, Method <code>GET</code>. For writes choose the method, Body Content Type <i>JSON</i>.</li>
              <li>Shortcut: <b>Import cURL</b> in the HTTP Request node accepts any curl example on this page.</li>
            </ol>
            <h3>Receive webhooks</h3>
            <ol className="docs-steps">
              <li>Add a <b>Webhook</b> node (POST), open Options → turn on <b>Raw Body</b>, copy its <i>Production URL</i>.</li>
              <li>Paste the URL in Admin → Developers → Add a webhook, press <b>Send test</b>.</li>
              <li>Add a <b>Code</b> node after it to check the signature:</li>
            </ol>
            <CodeBlock lang="javascript (n8n Code node)" code={`const crypto = require('crypto');
const h = $json.headers;
const ts = h['x-rohtrello-timestamp'];
// With "Raw Body" on, n8n keeps the exact bytes as binary data
const raw = Buffer.from($binary.data.data, 'base64').toString('utf8');
const want = 'sha256=' + crypto.createHmac('sha256', $env.ROHTRELLO_WEBHOOK_SECRET).update(ts + '.' + raw).digest('hex');
if (want !== h['x-rohtrello-signature']) throw new Error('Bad signature');
if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) throw new Error('Too old');
return [{ json: JSON.parse(raw) }];`} />
            <p className="docs-note">Where n8n stores the raw body can differ between versions; look at the Webhook node&apos;s output once and adjust <code>$binary.data</code> if needed. Allow <code>crypto</code> in the Code node (<code>NODE_FUNCTION_ALLOW_BUILTIN=crypto</code>) on self-hosted n8n.</p>
          </section>

          <section id="python">
            <h2>Python</h2>
            <h3>Client</h3>
            <CodeBlock lang="python" code={`import os, requests

BASE = "${base}"
S = requests.Session()
S.headers["Authorization"] = f"Bearer {os.environ['ROHTRELLO_KEY']}"

def call(method, path, **kw):
    r = S.request(method, BASE + path, timeout=30, **kw)
    if r.status_code >= 400:
        raise RuntimeError(r.json()["error"])  # {"code": ..., "message": ...}
    return r.json()

card = call("GET", "/cards/TEST-013")["card"]
print(card["title"]["text"], card["list"]["name"], card["status"]["missing"])

call("POST", "/cards/TEST-013/comments", json={"body": "Checked by the Python bot"})
call("PATCH", "/cards/TEST-013", json={"description": "Written by the agent"})`} />
            <h3>Upload a voice-over</h3>
            <CodeBlock lang="python" code={`path = "voiceover.mp3"
size = os.path.getsize(path)
up = call("POST", "/cards/TEST-013/files/upload-url",
          json={"slot": "audio", "name": "voiceover.mp3", "type": "audio/mpeg", "bytes": size})
with open(path, "rb") as f:
    requests.put(up["upload_url"], data=f, headers=up["headers"], timeout=600).raise_for_status()
call("POST", "/cards/TEST-013/files/confirm",
     json={"slot": "audio", "key": up["key"], "name": "voiceover.mp3"})`} />
            <h3>Receive webhooks (Flask)</h3>
            <CodeBlock lang="python" code={`import hmac, hashlib, os, time
from flask import Flask, request, abort

app = Flask(__name__)
SECRET = os.environ["ROHTRELLO_WEBHOOK_SECRET"].encode()

@app.post("/rohtrello")
def hook():
    ts = request.headers.get("X-Rohtrello-Timestamp", "")
    raw = request.get_data()  # exact bytes, before any JSON parsing
    want = "sha256=" + hmac.new(SECRET, ts.encode() + b"." + raw, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(want, request.headers.get("X-Rohtrello-Signature", "")):
        abort(401)
    if abs(time.time() - int(ts or 0)) > 300:
        abort(401)
    event = request.get_json()
    print(event["event"], event["card"]["code"])
    return "", 204`} />
          </section>

          <section id="agents">
            <h2>AI agents</h2>
            <p>Agents can use Rohtrello as a set of tools:</p>
            <ul>
              <li><b>From the OpenAPI file:</b> point any OpenAPI-aware agent builder at <code>{base}/openapi.json</code> (custom GPT actions, LangChain&apos;s OpenAPI toolkit, n8n&apos;s AI Agent with HTTP Request tools). Every endpoint has a plain summary the model can read.</li>
              <li><b>Hand-written tools:</b> wrap the few calls the agent needs, as below. Give the agent its own key, limited to the boards it works on, and read only unless it must change things.</li>
            </ul>
            <CodeBlock lang="python (tools for any agent framework)" code={`# Each function is one tool; the docstring is what the model reads.
def find_cards(text: str = "", board: str = "TEST") -> list:
    """Find cards on a board whose titles or description contain text."""
    return call("GET", "/cards", params={"board": board, "q": text})["cards"]

def read_card(card: str) -> dict:
    """Every field of a card (titles, script, files, checklists, labels, status)."""
    return call("GET", f"/cards/{card}")["card"]

def write_titles(card: str, a: str, b: str, c: str) -> dict:
    """Save three title ideas for the A/B test."""
    return call("PATCH", f"/cards/{card}", json={"title_a": a, "title_b": b, "title_c": c})["card"]

def comment(card: str, text: str) -> dict:
    """Leave a note on the card for the team."""
    return call("POST", f"/cards/{card}/comments", json={"body": text})["comment"]`} />
            <p className="docs-note">Moves into Ready to publish are refused (409) until the card is complete, so an agent cannot skip the team&apos;s checks.</p>
          </section>

          <section id="upload-post">
            <h2>Example: upload-post when a card is ready</h2>
            <ol className="docs-steps">
              <li>Webhook on <code>card.ready_to_publish</code>.</li>
              <li><code>GET /cards/{"{card.id}"}</code>: chosen title <code>title.text</code>, <code>description</code>, chosen thumbnail <code>thumbnail[thumbnail.chosen].download_url</code>, video <code>final_render_url</code>.</li>
              <li>Send them to upload-post.</li>
              <li>When it is live: <code>POST /cards/{"{card.id}"}/published</code> with the YouTube link. The card moves to Done and the 15-day rule starts.</li>
              <li>If it fails: <code>POST /cards/{"{card.id}"}/comments</code> with the reason, so the team sees it on the card.</li>
            </ol>
          </section>

          {byTag.map((g) => (
            <section key={g.tag} id={`ref-${slug(g.tag)}`} className="docs-ref">
              <h2>{g.tag}</h2>
              {g.ops.map(({ path, method, op }) => {
                const params = (op.parameters ?? []).filter((p) => p.in !== "header");
                const body = op.requestBody ? fields(op.requestBody.content["application/json"].schema, spec.components.schemas) : [];
                return (
                  <article key={method + path} id={slug(`${method} ${path}`)} className="docs-op">
                    <h3><span className={`docs-m docs-m-${method}`}>{method.toUpperCase()}</span><code>{path}</code></h3>
                    <p>{op.summary}{op.description ? ` ${op.description}` : ""}</p>
                    {params.length > 0 && (
                      <table className="docs-table">
                        <thead><tr><th>Parameter</th><th>In</th><th>Notes</th></tr></thead>
                        <tbody>{params.map((p) => <tr key={p.name}><td><code>{p.name}</code>{p.required ? " *" : ""}</td><td>{p.in}</td><td>{p.description ?? ""}</td></tr>)}</tbody>
                      </table>
                    )}
                    {body.length > 0 && (
                      <table className="docs-table">
                        <thead><tr><th>Body field</th><th>Type</th><th>Notes</th></tr></thead>
                        <tbody>{body.map((f) => <tr key={f.name}><td><code>{f.name}</code>{f.required ? " *" : ""}</td><td>{f.type}</td><td>{f.note}</td></tr>)}</tbody>
                      </table>
                    )}
                    <CodeBlock lang="curl" code={curlFor(base, method, path, op)} />
                  </article>
                );
              })}
            </section>
          ))}
          <p className="docs-foot">* required. Every write needs a write key. Questions or a missing endpoint: ask the Rohtrello admin.</p>
        </main>
      </div>
    </div>
  );
}
