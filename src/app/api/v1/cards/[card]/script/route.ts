// PUT /api/v1/cards/{id or code}/script: { "body": "...", "file_name"?: "..." }. Write key.
//   Saved as a new script version and becomes the card's current script
//   (the newest 4 versions are kept, as in the app).
import { cardJson } from "@/lib/api/card-json";
import { ApiError, apiAuth, cardDo, findCard, handle, ok, readBody, text } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export function PUT(request: Request, { params }: { params: Promise<{ card: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const card = await findCard((await params).card, key);
    const body = await readBody(request);
    if (typeof body.body !== "string" || !body.body.trim()) throw new ApiError(400, "invalid", "body (the script text) is required.");
    const script = body.body.replace(/\r\n/g, "\n");
    if (script.length > 200_000) throw new ApiError(400, "invalid", "The script is too long (200,000 characters at most).");
    await cardDo(key, card.id, "script", { body: script, file_name: text(body, "file_name", 200, false) ?? "" });
    return ok({ card: await cardJson(card.id) });
  });
}
