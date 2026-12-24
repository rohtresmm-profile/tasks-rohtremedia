// Phase 8: AI rewrite. Sends a card's thumbnails (A, B, C) and its current
// script to OpenAI and gets back one title per thumbnail plus a description
// with hashtags. Server only: the key never reaches the browser.
// Uses the Responses API with a strict JSON schema, so the answer always has
// the same shape. Images are sent as data (read from R2 here), so OpenAI never
// needs a link to the private bucket.
import "server-only";
import { integrationKey, integrationOption } from "@/lib/integrations";
import { signR2 } from "@/lib/r2";
import { byteLength, DESCRIPTION_MAX, TITLE_MAX } from "@/lib/card-rules";

export type Abc = "a" | "b" | "c";
export type AiThumb = { option: Abc; key: string; mime: string };
export type AiResult = { titles: Partial<Record<Abc, string>>; description: string; hashtags: string[]; model: string; inputTokens: number | null; outputTokens: number | null };

const SCRIPT_LIMIT = 60_000; // characters of script sent (a long video script is about 15,000 to 25,000)

// Key and model: Admin > Integrations first, else OPENAI_API_KEY / OPENAI_MODEL.
export const aiModel = async () => (await integrationOption("openai", "model")) || "gpt-5.4-mini";
export const aiReady = async () => (await integrationKey("openai")).length > 20;

const INSTRUCTIONS = `You write YouTube packaging (titles and descriptions) for a YouTube production team.

You receive the video's script and up to three thumbnail options, labelled A, B and C.

Titles (for a YouTube A/B test of title and thumbnail pairs)
- Look at the thumbnails one at a time, in order: A, then B, then C. For each one, notice what it shows (people, expressions, objects, any text on it), then write its title before moving to the next.
- The pairs will be tested against each other on YouTube, so each title must take a clearly different angle (for example curiosity, result, challenge), not three rewordings of one idea.
- Write exactly one title for each thumbnail you receive, made to be shown next to that thumbnail. Title and thumbnail must work as a pair: the title adds curiosity or context the image does not already say, and never just repeats text that is written on the thumbnail.
- Base every claim on the script. Do not invent numbers, names, events or results that are not in the script. No clickbait the video does not deliver.
- Each title at most ${TITLE_MAX} characters; aim for 40 to 70 so it is not cut off on phones. No < or > characters. No emoji. No hashtags in titles.
- Write in the same language as the script.
- For a thumbnail you did not receive, return an empty string.

Description
- First two lines: a hook that makes people want to watch, because only these show before "more".
- Then a short, honest summary of what the viewer will see or learn, in plain sentences. 600 to 1,500 characters in total.
- Do not invent links, timestamps, sponsors, social handles or calls to subscribe with made-up details. Do not include hashtags in the description text; return them separately.
- Same language as the script. No emoji.

Hashtags
- 3 to 5 hashtags that fit the video, each starting with #, no spaces, most important first.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["titles", "description", "hashtags"],
  properties: {
    titles: {
      type: "object",
      additionalProperties: false,
      required: ["a", "b", "c"],
      properties: { a: { type: "string" }, b: { type: "string" }, c: { type: "string" } },
    },
    description: { type: "string" },
    hashtags: { type: "array", items: { type: "string" } },
  },
};

/** Shortens a title to the limit at a word boundary and removes characters YouTube refuses. */
export function cleanTitle(t: string): string {
  let s = String(t ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  if (s.length > TITLE_MAX) {
    const cut = s.slice(0, TITLE_MAX);
    const space = cut.lastIndexOf(" ");
    s = (space > 60 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, "");
  }
  return s;
}

export function cleanHashtags(list: unknown): string[] {
  const out: string[] = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const tag = "#" + String(raw ?? "").replace(/^#+/, "").replace(/[^\p{L}\p{N}_]/gu, "");
    if (tag.length > 1 && tag.length <= 40 && !out.some((x) => x.toLowerCase() === tag.toLowerCase())) out.push(tag);
    if (out.length === 5) break;
  }
  return out;
}

/** The description as it goes on the card: text, a blank line, then the hashtags. Kept inside YouTube's 5,000 bytes. */
export function descriptionWithTags(text: string, tags: string[]): string {
  const body = String(text ?? "").replace(/\r\n/g, "\n").replace(/[<>]/g, "").trim();
  const tail = tags.length ? `\n\n${tags.join(" ")}` : "";
  let d = body + tail;
  while ((d.length > DESCRIPTION_MAX || byteLength(d) > DESCRIPTION_MAX) && d.length > tail.length) {
    const b = body.slice(0, Math.max(0, d.length - tail.length - 200)).replace(/\s+\S*$/, "");
    d = b + tail;
    if (!b) break;
  }
  return d;
}

async function imageData(t: AiThumb): Promise<string | null> {
  try {
    const res = await fetch(signR2("GET", t.key, { expires: 300 }), { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return `data:${t.mime};base64,${buf.toString("base64")}`;
  } catch { return null; }
}

type OpenAiResponse = {
  status?: string;
  error?: { message?: string } | null;
  incomplete_details?: { reason?: string } | null;
  output?: { type?: string; content?: { type?: string; text?: string; refusal?: string }[] }[];
  usage?: { input_tokens?: number; output_tokens?: number };
};

export async function runAiRewrite(input: { script: string; workingTitle: string; thumbs: AiThumb[] }):
  Promise<{ ok: true; result: AiResult } | { ok: false; error: string }> {
  if (!(await aiReady())) return { ok: false, error: "AI rewrite is not connected yet. Add the OpenAI key in Admin > Integrations (or OPENAI_API_KEY on the server)." };

  const images = await Promise.all(input.thumbs.map(async (t) => ({ t, data: await imageData(t) })));
  const usable = images.filter((x): x is { t: AiThumb; data: string } => Boolean(x.data));
  if (!usable.length) return { ok: false, error: "The thumbnails could not be read from storage. Please try again." };

  const script = input.script.length > SCRIPT_LIMIT ? `${input.script.slice(0, SCRIPT_LIMIT)}\n[script shortened]` : input.script;
  const content: unknown[] = [
    { type: "input_text", text: `Working title (may be weak, do not just copy it): ${input.workingTitle || "(none)"}\n\nThumbnails received: ${usable.map((x) => x.t.option.toUpperCase()).join(", ")}.\n\nSCRIPT:\n${script}` },
  ];
  for (const x of usable) {
    content.push({ type: "input_text", text: `Thumbnail ${x.t.option.toUpperCase()}:` });
    content.push({ type: "input_image", image_url: x.data, detail: "low" });
  }

  const model = await aiModel();
  const openaiKey = await integrationKey("openai");
  let res: Response;
  try {
    res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
      body: JSON.stringify({
        model,
        instructions: INSTRUCTIONS,
        input: [{ role: "user", content }],
        text: { format: { type: "json_schema", name: "youtube_packaging", strict: true, schema: SCHEMA } },
        reasoning: { effort: "low" },
        max_output_tokens: 6000,
        store: false,
      }),
      signal: AbortSignal.timeout(110_000),
    });
  } catch (e) {
    const timeout = e instanceof Error && e.name === "TimeoutError";
    return { ok: false, error: timeout ? "OpenAI took too long to answer. Please try again." : "Could not reach OpenAI. Check the connection and try again." };
  }

  const body = (await res.json().catch(() => null)) as OpenAiResponse | null;
  if (!res.ok) {
    if (res.status === 401) return { ok: false, error: "OpenAI refused the API key. Check OPENAI_API_KEY in the server settings." };
    if (res.status === 429) return { ok: false, error: "OpenAI says the limit is reached or the account has no credit left. Check Billing at platform.openai.com, then try again." };
    if (res.status === 404 || res.status === 400) return { ok: false, error: `OpenAI could not run the request (${res.status}${body?.error?.message ? `: ${body.error.message.slice(0, 160)}` : ""}).` };
    return { ok: false, error: `OpenAI had a problem (${res.status}). Please try again in a minute.` };
  }
  if (body?.status === "incomplete") return { ok: false, error: "The answer was cut short. Please try again." };

  const part = body?.output?.flatMap((o) => o.content ?? []).find((c) => c.type === "output_text" || c.type === "refusal");
  if (!part || part.type === "refusal" || !part.text) return { ok: false, error: "OpenAI did not return a suggestion for this card." };
  let parsed: { titles?: Record<string, unknown>; description?: unknown; hashtags?: unknown };
  try { parsed = JSON.parse(part.text); } catch { return { ok: false, error: "OpenAI's answer could not be read. Please try again." }; }

  const have = new Set(usable.map((x) => x.t.option));
  const titles: Partial<Record<Abc, string>> = {};
  for (const o of ["a", "b", "c"] as const) {
    const t = have.has(o) ? cleanTitle(String(parsed.titles?.[o] ?? "")) : "";
    if (t) titles[o] = t;
  }
  const hashtags = cleanHashtags(parsed.hashtags);
  const description = descriptionWithTags(String(parsed.description ?? ""), hashtags);
  if (!Object.keys(titles).length && !description) return { ok: false, error: "OpenAI returned an empty suggestion. Please try again." };

  return {
    ok: true,
    result: {
      titles, description, hashtags, model,
      inputTokens: typeof body?.usage?.input_tokens === "number" ? body.usage.input_tokens : null,
      outputTokens: typeof body?.usage?.output_tokens === "number" ? body.usage.output_tokens : null,
    },
  };
}
