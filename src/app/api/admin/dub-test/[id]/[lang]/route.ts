// GET /api/admin/dub-test/<dubbing id>/<language>: plays the dubbed audio of a
// Dubbing test through Rohtrello (admins only), so the ElevenLabs key never
// reaches the browser. Nothing is stored.
import { getMe } from "@/lib/auth";
import { integrationKey } from "@/lib/integrations";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; lang: string }> }) {
  const me = await getMe();
  if (!me?.isOwner) return new Response("Admins only", { status: 403 });
  const { id, lang } = await params;
  if (!/^[A-Za-z0-9]{6,64}$/.test(id) || !/^[a-z]{2,3}(-[A-Z]{2})?$/.test(lang)) return new Response("Not found", { status: 404 });
  const key = await integrationKey("elevenlabs");
  if (!key) return new Response("No ElevenLabs key", { status: 409 });
  const r = await fetch(`https://api.elevenlabs.io/v1/dubbing/${id}/audio/${lang}`, { headers: { "xi-api-key": key }, cache: "no-store" });
  if (!r.ok || !r.body) return new Response(`ElevenLabs answered ${r.status}`, { status: 502 });
  return new Response(r.body, {
    headers: {
      "Content-Type": r.headers.get("content-type") ?? "audio/mpeg",
      "Content-Disposition": `inline; filename="dub-test-${lang}.${(r.headers.get("content-type") ?? "").includes("mp4") ? "mp4" : "mp3"}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
