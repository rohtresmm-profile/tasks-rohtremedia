import { Avatar, TINTS } from "@/components/brand";
import { BoardList } from "@/components/board/board";
import { CardDetail } from "@/components/board/card-detail";
import { SAMPLE_LISTS, SAMPLE_PEOPLE, sampleCard } from "@/components/board/sample";
import { IconFilter, IconMore, IconPlus } from "@/components/icons";
import { requireMe } from "@/lib/auth";

export const metadata = { title: "Board design preview" };
type Search = Promise<Record<string, string | string[] | undefined>>;

// Design preview: the board and an opened card, with made-up sample data.
// Nothing here is saved. Phase 3 puts real boards into the same components.
export default async function DesignPreview({ searchParams }: { searchParams: Search }) {
  await requireMe();
  const sp = await searchParams;
  const open = typeof sp.card === "string" ? sampleCard(sp.card) : null;

  return (
    <div className="board-page" style={{ "--board": TINTS[0] } as React.CSSProperties}>
      <div className="preview-note">Design preview · sample data · nothing here is saved</div>
      <header className="board-bar">
        <h1>TFT Gaming</h1>
        <span className="board-code">TFT</span>
        <span className="board-bar-sep" />
        <div className="avatar-stack">
          {SAMPLE_PEOPLE.map((p) => <Avatar key={p} name={p} size={28} />)}
        </div>
        <div className="board-bar-end">
          <button type="button" className="bar-btn"><IconFilter size={16} /> Filter</button>
          <button type="button" className="bar-btn bar-btn-solid">Share</button>
          <button type="button" className="bar-btn bar-btn-icon" aria-label="Board menu"><IconMore size={16} /></button>
        </div>
      </header>

      <div className="board-canvas">
        {SAMPLE_LISTS.map((l) => (
          <BoardList key={l.id} list={l} cardHref={(code) => `/design?card=${code}`} />
        ))}
        <button type="button" className="add-list"><IconPlus size={16} /> Add another list</button>
      </div>

      {open && <CardDetail card={open.card} list={open.list} closeHref="/design" />}
    </div>
  );
}
