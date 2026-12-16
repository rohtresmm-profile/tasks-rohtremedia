// /developers: the Rohtrello API documentation (Phase 7B), for n8n, upload-post,
// Python scripts and AI agents. Public (no sign-in) like other platforms' docs:
// it holds no secrets. The reference part is built from the same OpenAPI
// description as /api/v1/openapi.json, so the two never disagree.
import Link from "next/link";
import { headers } from "next/headers";
import { WEBHOOK_EVENTS } from "@/lib/api/events";
import { openApi } from "@/lib/api/openapi";
import { LogoMark } from "@/components/brand";
import { IconAlert, IconArrowRight, IconBell, IconBolt, IconKey, IconScript, IconSpark, IconUpload } from "@/components/icons";
import { CodeBlock, CodeTabs, CopyText } from "./copy-code";
import { DocsNav, type NavResource } from "./docs-nav";

export const metadata = { title: "API documentation" };

type Schema = { type?: string | string[]; properties?: Record<string, Schema>; required?: string[]; description?: string; enum?: unknown[]; $ref?: string; allOf?: Schema[]; oneOf?: Schema[]; items?: Schema; maxLength?: number; example?: unknown; format?: string; default?: unknown };
type Param = { name: string; in: string; required?: boolean; description?: string; schema?: Schema };
type Op = { tags?: string[]; summary: string; description?: string; parameters?: Param[]; requestBody?: { content: { "application/json": { schema: Schema } } } };

const TAG_ORDER = ["Basics", "Search", "Boards", "Lists", "Cards", "Comments", "Checklists", "Labels and members", "Files", "Webhooks"];
const TAG_TEXT: Record<string, string> = {
  Basics: "Check a key and see which admin it acts as.",
  Search: "Find boards and cards by text.",
  Boards: "Boards the key can open, with their labels, people, custom fields and activity.",
  Lists: "The columns of a board: read, create, rename, recolour, archive and restore.",
  Cards: "Everything on a card: fields, moves, copies, publishing, links, script, custom fields and activity.",
  Comments: "Read, post, edit and delete comments.",
  Checklists: "Checklists and their items: add, tick, assign, set due dates.",
  "Labels and members": "Board labels, and who and what is on a card.",
  Files: "Upload thumbnails, voice-overs and other files in two steps.",
  Webhooks: "Register, switch and remove webhooks from code (also possible in Admin → Developers).",
};
/** "Create a list (write key)" → title "Create a list", write true */
const opTitle = (summary: string) => ({ title: summary.replace(/\s*\(write key\)\s*$/, ""), write: /\(write key\)/.test(summary) });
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

function samples(base: string, method: string, path: string, op: Op) {
  const url = base + path.replace("{card}", "TEST-013").replace("{board}", "TEST").replace("{list}", "LIST_ID")
    .replace("{label}", "LABEL_ID").replace("{user}", "USER_ID").replace("{field}", "FIELD_ID").replace("{id}", "ID");
  const body = op.requestBody ? EXAMPLES[`${method} ${path}`] ?? {} : null;
  const M = method.toUpperCase();
  const node = [
    `const res = await fetch("${url}", {`,
    `  method: "${M}",`,
    `  headers: {`,
    `    Authorization: \`Bearer \${process.env.ROHTRELLO_KEY}\`,`,
    ...(body ? [`    "Content-Type": "application/json",`] : []),
    `  },`,
    ...(body ? [`  body: JSON.stringify(${JSON.stringify(body, null, 2).replace(/\n/g, "\n  ")}),`] : []),
    `});`,
    `const data = await res.json();`,
  ].join("\n");
  const py = [
    `import os, requests`,
    ``,
    `r = requests.${method}(`,
    `    "${url}",`,
    `    headers={"Authorization": f"Bearer {os.environ['ROHTRELLO_KEY']}"},`,
    ...(body ? [`    json=${JSON.stringify(body).replace(/true/g, "True").replace(/false/g, "False").replace(/null/g, "None")},`] : []),
    `)`,
    `print(r.json())`,
  ].join("\n");
  return [{ lang: "curl", code: curlFor(base, method, path, op) }, { lang: "Node.js", code: node }, { lang: "Python", code: py }];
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
  "post /boards/{board}/lists": { name: "Thumbnails", position: "bottom" },
  "patch /lists/{list}": { name: "Final review", color: "violet" },
  "patch /boards/{board}/labels/{label}": { name: "Urgent", color: "red_dark" },
  "patch /cards/{card}/comments/{id}": { body: "Updated note from the bot." },
  "post /cards/{card}/copy": { list_id: "LIST_ID", title: "Part 2: highlights" },
  "post /webhooks": { name: "n8n upload-post", url: "https://n8n.example.com/webhook/rohtrello", events: ["card.ready_to_publish"] },
  "patch /webhooks/{id}": { active: false },
};

export default async function DevelopersPage() {
  const site = await origin();
  const base = `${site}/api/v1`;
  const spec = openApi(site) as unknown as { paths: Record<string, Record<string, Op>>; components: { schemas: Record<string, Schema> } };
  const ops = Object.entries(spec.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, op]) => ({ path, method, op, tag: op.tags?.[0] ?? "Basics" })));
  const byTag = TAG_ORDER.map((tag) => ({ tag, ops: ops.filter((o) => o.tag === tag) })).filter((g) => g.ops.length);

  const guides = [
    { id: "start", label: "Overview" }, { id: "quick", label: "Quick start" }, { id: "auth", label: "Keys and access" },
    { id: "errors", label: "Errors and limits" }, { id: "webhooks", label: "Webhooks" }, { id: "n8n", label: "n8n" },
    { id: "python", label: "Python" }, { id: "agents", label: "AI agents" }, { id: "upload-post", label: "upload-post flow" },
  ];
  const opId = (method: string, path: string) => slug(`${method} ${path}`);
  const resources: NavResource[] = byTag.map((g) => ({
    id: `ref-${slug(g.tag)}`, label: g.tag,
    ops: g.ops.map((o) => ({ id: opId(o.method, o.path), method: o.method, label: opTitle(o.op.summary).title })),
  }));
  const tiles = [
    { id: "n8n", icon: <IconBolt size={18} />, title: "n8n automations", text: "HTTP Request node with a Header Auth key; Webhook node for events." },
    { id: "python", icon: <IconScript size={18} />, title: "Python and scripts", text: "A short client, file uploads and a signed webhook receiver." },
    { id: "agents", icon: <IconSpark size={18} />, title: "AI agents", text: "Import openapi.json as tools, or wrap the calls an agent needs." },
    { id: "upload-post", icon: <IconUpload size={18} />, title: "upload-post", text: "Ready to publish → upload → mark published with the YouTube link." },
  ];
  const errorRows = [
    ["400", "invalid, bad_json", "A field is wrong; the message says which"],
    ["401", "unauthorized", "No key, wrong key or revoked key"],
    ["403", "forbidden", "A read key tried to write"],
    ["404", "not_found", "Not there, or outside the key's boards"],
    ["409", "not_ready", "The card is not complete enough for Ready to publish"],
    ["429", "rate_limited", "More than 120 requests in a minute for this key"],
  ];

  return (
    <div className="docs">
      <header className="docs-top">
        <Link href="/developers" className="tb-brand docs-brand" aria-label="Rohtrello API documentation">
          <span className="tb-logo"><LogoMark size={30} animated /></span>
          <span className="tb-word">Roh<span>trello</span></span>
          <span className="docs-chip">Developers</span>
        </Link>
        <nav className="docs-top-nav">
          <a href={`${base}/openapi.json`} target="_blank" rel="noreferrer">openapi.json</a>
          <Link href="/admin/developers">API keys and webhooks</Link>
          <Link href="/boards" className="btn btn-primary btn-sm">Open Rohtrello</Link>
        </nav>
      </header>

      <div className="docs-body">
        <aside className="docs-side"><DocsNav guides={guides} resources={resources} /></aside>

        <main className="docs-main">
          <section id="start" className="docs-hero">
            <p className="docs-eyebrow">Rohtrello API · v1</p>
            <h1>Build on Rohtrello</h1>
            <p className="docs-lead">
              Read and change boards and cards from n8n, upload-post, Python and AI agents, and get a signed webhook the moment
              something happens. Every change runs through the same rules as the app: the Ready-to-publish check, activity log,
              notifications and automations.
            </p>
            <div className="docs-base">
              <span className="docs-base-label">Base URL</span>
              <code>{base}</code>
              <CopyText value={base} />
            </div>
            <div className="docs-hero-actions">
              <Link href="/admin/developers" className="btn btn-primary"><IconKey size={16} /> Get an API key</Link>
              <a href="#ref-cards" className="btn btn-ghost-dark">Browse endpoints <IconArrowRight size={16} /></a>
            </div>
          </section>

          <div className="docs-tiles">
            {tiles.map((t) => (
              <a key={t.id} href={`#${t.id}`} className="docs-tile">
                <span className="docs-tile-icon">{t.icon}</span>
                <b>{t.title}</b>
                <span>{t.text}</span>
              </a>
            ))}
          </div>

          <Panel id="quick" icon={<IconBolt size={18} />} title="Quick start">
            <ol className="docs-steps">
              <li>An admin makes a key in <Link href="/admin/developers">Admin → Developers</Link>: read only, or read and write, optionally limited to some boards. It is shown once.</li>
              <li>Send it as a Bearer token with every request.</li>
              <li>Name cards by id or code (<code>TEST-013</code>) and boards by id or code (<code>TEST</code>).</li>
            </ol>
            <CodeBlock lang="bash" code={`export ROHTRELLO_KEY=rtk_your_key_here\ncurl "${base}/boards" -H "Authorization: Bearer $ROHTRELLO_KEY"`} />
            <dl className="docs-facts">
              <div><dt>Format</dt><dd>JSON in, JSON out</dd></div>
              <div><dt>Auth</dt><dd><code>Bearer rtk_…</code></dd></div>
              <div><dt>Limit</dt><dd>120 requests a minute per key</dd></div>
              <div><dt>Spec</dt><dd><a href={`${base}/openapi.json`}>OpenAPI 3.1</a></dd></div>
            </dl>
          </Panel>

          <Panel id="auth" icon={<IconKey size={18} />} title="Keys and access">
            <ul className="docs-list">
              <li>A key acts as the admin who made it. Its changes appear in Activity under that admin&apos;s name.</li>
              <li><b>Read</b> keys can only use <code>GET</code>. <b>Write</b> keys can also create and change.</li>
              <li>A key limited to some boards sees nothing else; other boards answer <code>404</code>.</li>
              <li>Revoking a key stops it at once. Keys also stop if their admin is suspended.</li>
              <li>Keep keys in your tool&apos;s credential store (n8n credentials, environment variables), never in shared files or chats.</li>
            </ul>
          </Panel>

          <Panel id="errors" icon={<IconAlert size={18} />} title="Errors and limits">
            <CodeBlock lang="json" code={`{ "error": { "code": "not_ready", "message": "Missing: thumbnail B, voice-over" } }`} />
            <table className="docs-table">
              <thead><tr><th>Status</th><th>Code</th><th>Meaning</th></tr></thead>
              <tbody>
                {errorRows.map(([s, c, m]) => (
                  <tr key={s}><td><span className={`docs-status docs-status-${s[0]}`}>{s}</span></td><td><code>{c}</code></td><td>{m}</td></tr>
                ))}
              </tbody>
            </table>
            <div className="docs-callouts">
              <p><b>Safe retries.</b> Send an <code>Idempotency-Key</code> header with a <code>POST</code>. Repeating it within 24 hours returns the first answer and changes nothing twice.</p>
              <p><b>File links</b> (<code>url</code>, <code>download_url</code>) are signed and work for about an hour (<code>url_expires_at</code>). Ask again for fresh ones.</p>
            </div>
          </Panel>

          <Panel id="webhooks" icon={<IconBell size={18} />} title="Webhooks">
            <p>Rohtrello calls your https address when something happens. Add one in Admin → Developers, pick events and boards, and copy the signing secret (<code>whsec_…</code>, shown once).</p>
            <div className="docs-events">
              {WEBHOOK_EVENTS.map(([e, d]) => <div key={e}><code>{e}</code><span>{d}</span></div>)}
            </div>
            <CodeBlock lang="http" code={`POST https://your-n8n.example.com/webhook/rohtrello
X-Rohtrello-Event: card.ready_to_publish
X-Rohtrello-Delivery: 0f6c…
X-Rohtrello-Timestamp: 1765800000
X-Rohtrello-Signature: sha256=5d41…

{
  "id": "0f6c…", "event": "card.ready_to_publish", "created_at": "2026-12-15T10:00:00Z", "attempt": 1,
  "card": { "id": "…", "code": "TEST-013", "title": "…", "board": { … }, "list": { … }, "path": "/b/TEST?card=13" },
  "data": {}
}`} />
            <ul className="docs-list">
              <li><b>Verify every call:</b> HMAC-SHA256 of <code>&lt;timestamp&gt;.&lt;raw body&gt;</code> with the secret, as hex, must equal the signature header. Refuse timestamps older than 5 minutes.</li>
              <li>Answer with any 2xx within 10 seconds. Otherwise it is retried after 1, 5 and 30 minutes, then marked failed (<b>Try again</b> in the delivery log).</li>
              <li><code>card.moved</code> carries <code>data.from_list</code> and <code>data.to_list</code>. For the rest, call <code>GET /cards/{"{card.id}"}</code>.</li>
              <li>The address must be public https. Copy the receiving URL, not a page address with <code>#</code> in it.</li>
            </ul>
          </Panel>

          <Panel id="n8n" icon={<IconBolt size={18} />} title="n8n">
            <h3>Call the API</h3>
            <ol className="docs-steps">
              <li>Credentials → New → <b>Header Auth</b>. Name <code>Authorization</code>, value <code>Bearer rtk_…</code>.</li>
              <li>Add an <b>HTTP Request</b> node, Authentication <i>Generic credential type → Header Auth</i>, pick it.</li>
              <li>URL e.g. <code>{base}/cards/{"{{ $json.card.id }}"}</code>. For writes pick the method and Body Content Type <i>JSON</i>.</li>
              <li>Shortcut: <b>Import cURL</b> in the HTTP Request node accepts every curl example on this page.</li>
            </ol>
            <h3>Receive webhooks</h3>
            <ol className="docs-steps">
              <li>Add a <b>Webhook</b> node (POST), Options → turn on <b>Raw Body</b>, copy its <i>Production URL</i>.</li>
              <li>Paste it in Admin → Developers → Add a webhook, then <b>Send test</b>.</li>
              <li>Add a <b>Code</b> node after it to check the signature:</li>
            </ol>
            <CodeBlock lang="javascript · n8n Code node" code={`const crypto = require('crypto');
const h = $json.headers;
const ts = h['x-rohtrello-timestamp'];
// With "Raw Body" on, n8n keeps the exact bytes as binary data
const raw = Buffer.from($binary.data.data, 'base64').toString('utf8');
const want = 'sha256=' + crypto.createHmac('sha256', $env.ROHTRELLO_WEBHOOK_SECRET).update(ts + '.' + raw).digest('hex');
if (want !== h['x-rohtrello-signature']) throw new Error('Bad signature');
if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) throw new Error('Too old');
return [{ json: JSON.parse(raw) }];`} />
            <p className="docs-note">Where n8n stores the raw body can differ between versions; check the Webhook node&apos;s output once and adjust <code>$binary.data</code> if needed. On self-hosted n8n allow <code>crypto</code> (<code>NODE_FUNCTION_ALLOW_BUILTIN=crypto</code>).</p>
          </Panel>

          <Panel id="python" icon={<IconScript size={18} />} title="Python">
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
          </Panel>

          <Panel id="agents" icon={<IconSpark size={18} />} title="AI agents">
            <div className="docs-two">
              <div className="docs-mini"><b>From the OpenAPI file</b><span>Point an OpenAPI-aware builder at <code>{base}/openapi.json</code>: custom GPT actions, LangChain&apos;s OpenAPI toolkit, n8n&apos;s AI Agent with HTTP Request tools. Every endpoint has a plain summary the model can read.</span></div>
              <div className="docs-mini"><b>Hand-written tools</b><span>Wrap only the calls the agent needs. Give it its own key, limited to its boards, and read only unless it must change things.</span></div>
            </div>
            <CodeBlock lang="python · tools for any agent framework" code={`# Each function is one tool; the docstring is what the model reads.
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
          </Panel>

          <Panel id="upload-post" icon={<IconUpload size={18} />} title="Example: upload-post when a card is ready">
            <ol className="docs-flow">
              <li><b>Webhook</b><span><code>card.ready_to_publish</code> arrives in n8n.</span></li>
              <li><b>Read the card</b><span><code>GET /cards/{"{card.id}"}</code>: <code>title.text</code>, <code>description</code>, <code>thumbnail[thumbnail.chosen].download_url</code>, <code>final_render_url</code>.</span></li>
              <li><b>Upload</b><span>Send them to upload-post.</span></li>
              <li><b>Mark published</b><span><code>POST /cards/{"{card.id}"}/published</code> with the YouTube link. The card moves to Done and the 15-day rule starts.</span></li>
              <li><b>If it fails</b><span><code>POST /cards/{"{card.id}"}/comments</code> with the reason, so the team sees it on the card.</span></li>
            </ol>
          </Panel>

          <div className="docs-ref-head">
            <p className="docs-eyebrow">REST API reference</p>
            <h2>Endpoints</h2>
            <p>Every resource lists its operations; each one has its fields on the left and ready code on the right. <span className="docs-req">*</span> required.</p>
          </div>
          {byTag.map((g) => (
            <section key={g.tag} id={`ref-${slug(g.tag)}`} className="docs-res">
              <div className="docs-res-head">
                <div>
                  <h2>{g.tag}</h2>
                  <p>{TAG_TEXT[g.tag] ?? ""}</p>
                </div>
                <div className="docs-opbox">
                  <p>Operations</p>
                  <div className="docs-opbox-list">
                    {g.ops.map((o) => (
                      <a key={o.method + o.path} href={`#${opId(o.method, o.path)}`}>
                        <span className={`docs-opbox-m docs-opbox-${o.method}`}>{o.method === "delete" ? "DEL" : o.method.toUpperCase()}</span>
                        <code>{o.path}</code>
                      </a>
                    ))}
                  </div>
                </div>
              </div>
              {g.ops.map(({ path, method, op }) => {
                const params = (op.parameters ?? []).filter((p) => p.in !== "header");
                const idem = (op.parameters ?? []).some((p) => p.in === "header");
                const body = op.requestBody ? fields(op.requestBody.content["application/json"].schema, spec.components.schemas) : [];
                const t = opTitle(op.summary);
                return (
                  <article key={method + path} id={opId(method, path)} className="docs-opr">
                    <div className="docs-opr-text">
                      <h3>
                        <span className={`docs-m docs-m-${method}`}>{method === "delete" ? "DEL" : method.toUpperCase()}</span>
                        {t.title}
                      </h3>
                      <div className="docs-opr-tags">
                        <span className={t.write ? "docs-tag docs-tag-write" : "docs-tag"}>{t.write ? "Write key" : "Read key"}</span>
                        {idem && <span className="docs-tag">Idempotency-Key</span>}
                      </div>
                      {op.description && <p>{op.description}</p>}
                      {params.length > 0 && (<>
                        <h4>{params.some((p) => p.in === "path") ? "Path and query parameters" : "Query parameters"}</h4>
                        <dl className="docs-fields">
                          {params.map((p) => (
                            <div key={p.name}>
                              <dt><code>{p.name}</code>{p.required && <span className="docs-req">*</span>}<span className="docs-type">{p.in}</span></dt>
                              <dd>{p.description ?? ""}</dd>
                            </div>
                          ))}
                        </dl>
                      </>)}
                      {body.length > 0 && (<>
                        <h4>Body (JSON)</h4>
                        <dl className="docs-fields">
                          {body.map((f) => (
                            <div key={f.name}>
                              <dt><code>{f.name}</code>{f.required && <span className="docs-req">*</span>}<span className="docs-type">{f.type}</span></dt>
                              <dd>{f.note}</dd>
                            </div>
                          ))}
                        </dl>
                      </>)}
                    </div>
                    <div className="docs-opr-code">
                      <CodeTabs title={path} method={method} samples={samples(base, method, path, op)} />
                    </div>
                  </article>
                );
              })}
            </section>
          ))}
          <footer className="docs-foot">
            <LogoMark size={20} /> <span>Rohtrello by RohTre Media · API v1 · Questions or a missing endpoint: ask the Rohtrello admin.</span>
          </footer>
        </main>
      </div>
    </div>
  );
}

function Panel({ id, icon, title, children }: { id: string; icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="docs-panel">
      <header className="docs-panel-head"><span className="docs-panel-icon">{icon}</span><h2>{title}</h2></header>
      {children}
    </section>
  );
}
