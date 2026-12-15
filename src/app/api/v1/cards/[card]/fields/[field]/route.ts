// PUT /api/v1/cards/{id or code}/fields/{field id}: { "value": ... }. Write key.
//   text: "..."; number: 12.5; date: ISO time; checkbox: true/false;
//   dropdown: option id; member: user id. null clears the value.
// Field ids and dropdown options: GET /api/v1/boards/{board}/fields.
import { cardJson } from "@/lib/api/card-json";
import { ApiError, apiAuth, cardDo, findCard, handle, ok, pathId, readBody } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export function PUT(request: Request, { params }: { params: Promise<{ card: string; field: string }> }) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const p = await params;
    const card = await findCard(p.card, key);
    const body = await readBody(request);
    if (!("value" in body)) throw new ApiError(400, "invalid", "Send { \"value\": ... } (null clears it).");
    const v = body.value;
    if (v !== null && !["string", "number", "boolean"].includes(typeof v)) throw new ApiError(400, "invalid", "value must be text, a number, true/false or null.");
    if (typeof v === "string" && v.length > 1000) throw new ApiError(400, "invalid", "value can have up to 1,000 characters.");
    await cardDo(key, card.id, "field", { field_id: pathId(p.field, "Field"), value: v });
    return ok({ card: await cardJson(card.id) });
  });
}
