// Board → Dubbing (Phase 9, 2026-12-25): its own page, like ElevenLabs'
// Dubbing screen. Opened from the Dubbing icon in the board bar.
import { notFound } from "next/navigation";
import { Crumbs } from "@/components/ui/crumbs";
import { requireMe } from "@/lib/auth";
import { DUB_LANGS } from "@/lib/dubbing";
import { supabaseServer } from "@/lib/supabase/server";
import { DubbingStudio } from "./dubbing-studio";

export const metadata = { title: "Dubbing" };
export const maxDuration = 300; // saving finished audio can take a while

export default async function DubbingPage({ params }: { params: Promise<{ code: string }> }) {
  await requireMe();
  const { code } = await params;
  const supabase = await supabaseServer();
  const { data: board } = await supabase.from("boards").select("id, name, code").eq("code", code).maybeSingle();
  if (!board) notFound();
  return (
    <div className="page-inner db">
      <Crumbs href={`/b/${board.code}`} parent={board.name} current="Dubbing" />
      <header className="db-head">
        <h1>Dubbing</h1>
        <p>Dub a published English video into other languages with ElevenLabs. Paste its YouTube link or pick a Published card, choose the languages and press Dub. The dubbed audio is kept for 15 days: download it and add it in YouTube Studio under Languages.</p>
      </header>
      <DubbingStudio boardId={board.id} langs={DUB_LANGS.map(([c, n]) => ({ code: c, name: n }))} />
    </div>
  );
}
