// POST /api/v1/cards/{id or code}/published: the video is live.
// Body: { "youtube_url": "https://www.youtube.com/watch?v=..." }. Write key.
// Saves the link and moves the card to the board's Done list (or marks it
// complete if the board has none), which starts the 15-day rule.
import { cardJson } from "@/lib/api/card-json";
import { YOUTUBE } from "@/lib/api/card-fields";
import { ApiError, apiAuth, cardWrite, findCard, handle, idempotent, readBody } from "@/lib/api/server";

export const dynamic = "force-dynamic";


export function POST(request: Request, { params }: { params: Promise<{ card: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const card = await findCard((await params).card, key);
    return idempotent(request, key, async () => {
      const body = await readBody(request);
      const url = typeof body.youtube_url === "string" ? body.youtube_url.trim() : "";
      if (!YOUTUBE.test(url)) throw new ApiError(400, "invalid", "youtube_url must be a YouTube video link (https://www.youtube.com/watch?v=<11 characters>, /shorts/ or youtu.be).");
      await cardWrite(key, "published", card.id, { youtube_url: url });
      return { status: 200, body: { card: await cardJson(card.id) } };
    });
  });
}
