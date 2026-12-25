// A finished dub's audio (board Dubbing page): plays inline, or downloads
// with ?download=1. Only for people who can open the board (row-level
// security on public.dubs decides). Redirects to a short-lived R2 link.
import { getMe } from "@/lib/auth";
import { viewR2 } from "@/lib/r2";
import { supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const LANG: Record<string, string> = {
  hi: "Hindi", es: "Spanish", pt: "Portuguese", ar: "Arabic", id: "Indonesian", fr: "French", de: "German", it: "Italian",
  ja: "Japanese", ko: "Korean", ru: "Russian", tr: "Turkish", ta: "Tamil", bn: "Bengali", ur: "Urdu", fil: "Filipino", pl: "Polish", nl: "Dutch",
};

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getMe())) return new Response("Sign in first.", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found.", { status: 404 });
  const supabase = await supabaseServer();
  const { data } = await supabase.from("dubs").select("title, target_lang, storage_key").eq("id", id).maybeSingle();
  if (!data?.storage_key) return new Response("This dub is not ready or was deleted.", { status: 404 });
  const ext = data.storage_key.split(".").pop() || "mp3";
  const name = `${data.title.replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 80) || "Dub"} - ${LANG[data.target_lang] ?? data.target_lang}.${ext}`;
  const download = new URL(request.url).searchParams.get("download") === "1";
  return Response.redirect(viewR2(data.storage_key, name, download), 302);
}
