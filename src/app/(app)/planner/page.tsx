import { Planner, type PlannerCard } from "@/components/planner/planner";
import { BottomDock } from "@/components/shell/bottom-dock";
import { InboxPanel } from "@/components/shell/inbox-panel";
import { requireMe } from "@/lib/auth";
import { boardTone } from "@/lib/board-bg";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Planner" };
type Search = Promise<Record<string, string | string[] | undefined>>;

// Planner (phase 4.5D): a month calendar of cards with a due date, across
// every board you can open (row-level security decides). Drag a card to
// another day to change its due date. Weeks start on Monday.
export default async function PlannerPage({ searchParams }: { searchParams: Search }) {
  const me = await requireMe();
  const sp = await searchParams;
  const now = new Date();
  const m = typeof sp.m === "string" && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [y, mo] = m.split("-").map(Number);
  // A little before and after the month, for the leading and trailing days of the grid.
  const from = new Date(Date.UTC(y, mo - 1, 1) - 8 * 86_400_000).toISOString();
  const to = new Date(Date.UTC(y, mo, 1) + 15 * 86_400_000).toISOString();
  const supabase = await supabaseServer();

  const [{ data: cards }, { data: boards }, { data: lists }, { data: lastVisit }] = await Promise.all([
    supabase.from("cards").select("id, number, board_id, list_id, title_a, title_b, title_c, title_chosen, due_at")
      .is("archived_at", null).not("due_at", "is", null).gte("due_at", from).lt("due_at", to).order("due_at"),
    supabase.from("boards").select("id, code, name, background").is("archived_at", null),
    supabase.from("lists").select("id, kind").is("archived_at", null),
    supabase.from("board_visits").select("board_id, boards(code)").eq("user_id", me.id).order("visited_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const boardOf = new Map((boards ?? []).map((b) => [b.id, b]));
  const kindOf = new Map((lists ?? []).map((l) => [l.id, l.kind]));
  const items: PlannerCard[] = (cards ?? [])
    .filter((c) => boardOf.has(c.board_id))
    .map((c) => {
      const b = boardOf.get(c.board_id)!;
      const title = (c.title_chosen === "b" ? c.title_b : c.title_chosen === "c" ? c.title_c : c.title_a) || c.title_a || "Untitled";
      return {
        id: c.id, number: c.number, title, due: c.due_at!, code: b.code, boardName: b.name,
        color: boardTone(b.background, b.code), done: kindOf.get(c.list_id) === "done",
      };
    });
  const lastCode = (lastVisit?.boards as { code: string } | null)?.code;

  return (
    <div className="planner-page">
      <div className="board-main">
        <InboxPanel />
        <Planner key={m} month={m} cards={items} />
      </div>
      <BottomDock active="planner" boardHref={lastCode ? `/b/${lastCode}` : "/boards"} />
    </div>
  );
}
