// POST /api/v1/cards/{id or code}/files/confirm: step 2 of a file upload.
// Body: { "slot": "audio", "key": "<from upload-url>", "name": "voice.mp3",
//         "duration": 312.5 (audio, optional), "width"/"height" (images, optional) }.
// Checks the file really arrived with an allowed type and size, then adds it
// to the card (thumbnails replace the old one). Write key.
import { cardJson } from "@/lib/api/card-json";
import { ApiError, apiAuth, cardWrite, findCard, handle, idempotent, readBody } from "@/lib/api/server";
import { checkUpload, isUploadSlot, THUMB_MIN_WIDTH } from "@/lib/file-rules";
import { removeStoredFiles } from "@/lib/file-store";
import { deleteR2, headR2, r2Ready } from "@/lib/r2";

export const dynamic = "force-dynamic";

const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v > 0 && v < max ? v : null);

export function POST(request: Request, { params }: { params: Promise<{ card: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const card = await findCard((await params).card, key);
    if (!r2Ready()) throw new ApiError(503, "storage_off", "File storage is not connected on this server.");
    return idempotent(request, key, async () => {
      const body = await readBody(request);
      const slot = body.slot;
      const objectKey = String(body.key ?? "");
      if (!isUploadSlot(slot)) throw new ApiError(400, "invalid", "slot must be thumb_a, thumb_b, thumb_c, audio, copyright or file.");
      if (!objectKey.startsWith(`boards/${card.boardId}/cards/${card.id}/${slot}/`) || objectKey.includes("..")) {
        throw new ApiError(400, "invalid", "That key does not belong to this card and slot. Use the key from upload-url.");
      }
      const head = await headR2(objectKey);
      if (!head) throw new ApiError(409, "not_uploaded", "The file has not arrived yet. PUT it to the upload_url first.");
      const name = String(body.name ?? "").trim().slice(0, 255) || "file";
      const fit = checkUpload(slot, name, head.type, head.bytes);
      if (!fit.ok) { await deleteR2(objectKey); throw new ApiError(400, "invalid", fit.error); }
      const width = num(body.width, 100000), height = num(body.height, 100000);
      if (slot.startsWith("thumb_") && width && width < THUMB_MIN_WIDTH) {
        await deleteR2(objectKey);
        throw new ApiError(400, "invalid", `Thumbnails must be at least ${THUMB_MIN_WIDTH} px wide.`);
      }
      let r: Awaited<ReturnType<typeof cardWrite>>;
      try {
        r = await cardWrite(key, "file", card.id, {
          slot, key: objectKey, name, mime: fit.mime, bytes: head.bytes,
          width: width ? Math.round(width) : null, height: height ? Math.round(height) : null,
          duration: num(body.duration, 999999),
        });
      } catch (e) { await deleteR2(objectKey); throw e; }
      if (r.replaced_keys?.length) await removeStoredFiles(r.replaced_keys);
      return { status: 201, body: { file_id: r.file_id, card: await cardJson(card.id) } };
    });
  });
}
