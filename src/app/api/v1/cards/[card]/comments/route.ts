// GET  /api/v1/cards/{id or code}/comments: newest first.
// POST /api/v1/cards/{id or code}/comments: { "body": "..." } (up to 5,000 characters). Write key.
//      Posted under the name of the admin who made the key; @mentions notify as in the app.
import { apiAuth, cardDo, findCard, handle, idempotent, ok, readBody, text } from "@/lib/api/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ card: string }> };

async function list(cardId: string) {
  const { data } = await supabaseAdmin().from("comments")
    .select("id, body, created_at, edited_at, author:profiles!comments_author_id_fkey(id, name)")
    .eq("card_id", cardId).order("created_at", { ascending: false }).limit(200);
  return data ?? [];
}

export function GET(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    const card = await findCard((await params).card, key);
    return ok({ comments: await list(card.id) });
  });
}

export function POST(request: Request, { params }: Ctx) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    const card = await findCard((await params).card, key);
    return idempotent(request, key, async () => {
      const body = text(await readBody(request), "body", 5000)!;
      const r = await cardDo(key, card.id, "comment", { body });
      const made = (await list(card.id)).find((c) => c.id === r.id);
      return { status: 201, body: { comment: made ?? { id: r.id, body } } };
    });
  });
}
