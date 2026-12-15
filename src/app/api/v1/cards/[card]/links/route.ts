// POST /api/v1/cards/{id or code}/links: { "url": "...", "title"?: "...", "reference"?: true }. Write key.
//   A normal link goes to Attachments (YouTube and Frame.io links count as videos).
//   reference: true adds a YouTube video to Reference videos instead.
import { cardJson } from "@/lib/api/card-json";
import { detectLink } from "@/lib/link-kind";
import { ApiError, apiAuth, cardDo, findCard, handle, idempotent, readBody, text } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: Promise<{ card: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const card = await findCard((await params).card, key);
    return idempotent(request, key, async () => {
      const body = await readBody(request);
      const info = detectLink(text(body, "url", 2000)!);
      if (!info.ok) throw new ApiError(400, "invalid", info.error);
      const reference = body.reference === true;
      if (reference && info.provider !== "youtube") throw new ApiError(400, "invalid", "Reference videos must be YouTube links.");
      const fallback = info.provider === "youtube" ? "YouTube video" : info.provider === "frameio" ? "Frame.io video" : info.host.replace(/^www\./, "");
      const title = (text(body, "title", 120, false) || fallback).slice(0, 120);
      const r = await cardDo(key, card.id, "link", { url: info.url, title, kind: reference ? "reference" : info.kind });
      return { status: 201, body: { link_id: r.id, card: await cardJson(card.id) } };
    });
  });
}
