// POST /api/v1/cards/{id or code}/files/upload-url: step 1 of a file upload.
// Body: { "slot": "audio", "name": "voice.mp3", "type": "audio/mpeg", "bytes": 123456 }.
// Slots: thumb_a, thumb_b, thumb_c, audio, copyright, file. Write key.
// Answer: a signed PUT link (15 minutes). PUT the bytes there with the given
// Content-Type, then call .../files/confirm with the key.
import { randomUUID } from "node:crypto";
import { ApiError, apiAuth, findCard, handle, ok, readBody } from "@/lib/api/server";
import { checkUpload, isUploadSlot } from "@/lib/file-rules";
import { r2Ready, signR2 } from "@/lib/r2";

export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: Promise<{ card: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const card = await findCard((await params).card, key);
    if (!r2Ready()) throw new ApiError(503, "storage_off", "File storage is not connected on this server.");
    const body = await readBody(request);
    const slot = body.slot;
    if (!isUploadSlot(slot)) throw new ApiError(400, "invalid", "slot must be thumb_a, thumb_b, thumb_c, audio, copyright or file.");
    const fit = checkUpload(slot, String(body.name ?? ""), String(body.type ?? ""), Number(body.bytes));
    if (!fit.ok) throw new ApiError(400, "invalid", fit.error);
    const objectKey = `boards/${card.boardId}/cards/${card.id}/${slot}/${randomUUID().replace(/-/g, "")}${fit.ext ? `.${fit.ext}` : ""}`;
    return ok({
      method: "PUT",
      upload_url: signR2("PUT", objectKey, { expires: 900, contentType: fit.mime }),
      headers: { "Content-Type": fit.mime },
      key: objectKey,
      expires_in: 900,
      next: `POST /api/v1/cards/${card.id}/files/confirm with { "slot": "${slot}", "key": "${objectKey}", "name": "..." }`,
    });
  });
}
