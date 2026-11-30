// Board building blocks: the list column and the card front.
// Presentational only. The /design preview feeds them sample data; in phase 3
// the board page feeds them rows from the database.
import Link from "next/link";
import { Avatar } from "@/components/brand";
import { IconCheckBox, IconClock, IconFilm, IconMore, IconPlus, IconScript, IconShort } from "@/components/icons";

export const SLOT_NAMES = ["Titles", "Thumbnails", "Description", "Script", "Audio", "Render", "Copyright"] as const;

export type LabelColor = "green" | "amber" | "orange" | "red" | "pink" | "violet" | "blue" | "teal" | "lime" | "slate";
export type Thumb = { bg: string; fg: string; text: string };
export type CardFaceData = {
  code: string; // TFV-042
  title: string;
  labels?: { text: string; color: LabelColor }[];
  thumb?: Thumb; // the chosen thumbnail (a real image from phase 5)
  slots: boolean[]; // 7 entries, true = valid
  people?: string[];
  daysLeft?: number; // only for cards in the Done list
  editingBy?: string; // someone has the card open right now
  hasRender?: boolean;
  due?: { text: string; state: "overdue" | "soon" | "later" | "done" }; // due date badge (phase 4.5C)
  complete?: boolean; // phase 4.6: complete tick
  template?: boolean;
  counts?: { videos: number; shorts: number; script: boolean; checks: [number, number] };
};
export type ListData = { id: string; name: string; kind: "normal" | "ready" | "done"; cards: CardFaceData[] };

/** Seven small dots, one per card section, filled when that section is valid. */
export function SlotPips({ slots }: { slots: boolean[] }) {
  const done = slots.filter(Boolean).length;
  return (
    <span className="pips" title={`${done} of ${slots.length} sections ready`}>
      {slots.map((ok, i) => (
        <i key={SLOT_NAMES[i] ?? i} className={ok ? "on" : ""} />
      ))}
      <b>{done}/{slots.length}</b>
    </span>
  );
}

export function ThumbArt({ thumb, label }: { thumb: Thumb; label?: string }) {
  return (
    <span className="thumb" style={{ background: thumb.bg, color: thumb.fg }}>
      <span className="thumb-text">{thumb.text}</span>
      {label && <span className="thumb-tag">{label}</span>}
    </span>
  );
}

/** Round "mark complete" tick before the title. Hidden until the card is
 *  hovered (it slides in and pushes the title over); once complete it stays,
 *  filled green, and the tick draws itself. */
function CompleteTick({ on, onToggle }: { on: boolean; onToggle?: () => void }) {
  if (!on && !onToggle) return null;
  const toggle = (e: React.SyntheticEvent) => { e.preventDefault(); e.stopPropagation(); onToggle?.(); };
  return (
    <span
      className={`ct${on ? " is-on" : ""}${onToggle ? "" : " is-static"}`}
      role={onToggle ? "checkbox" : undefined}
      aria-checked={onToggle ? on : undefined}
      aria-label={on ? "Complete" : "Mark complete"}
      title={onToggle ? (on ? "Mark not complete" : "Mark complete") : "Complete"}
      tabIndex={onToggle ? 0 : undefined}
      onClick={onToggle ? toggle : undefined}
      onKeyDown={onToggle ? (e) => { if (e.key === "Enter" || e.key === " ") toggle(e); } : undefined}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.75" /><path d="m5 8.2 2 2 4-4.4" /></svg>
    </span>
  );
}

export function CardFace({ card, href, onToggleComplete }: { card: CardFaceData; href?: string; onToggleComplete?: () => void }) {
  const body = (
    <>
      {card.thumb && <ThumbArt thumb={card.thumb} />}
      <div className="card-body">
        {card.labels && card.labels.length > 0 && (
          <div className="labels">
            {card.labels.map((l) => (
              <span key={`${l.color}-${l.text}`} className={`label label-${l.color}${l.text ? "" : " label-bar"}`} title={l.text || undefined}>{l.text}</span>
            ))}
          </div>
        )}
        {card.template && <span className="card-template">Template</span>}
        <p className={`card-title${card.complete ? " is-complete" : ""}`}>
          <CompleteTick on={Boolean(card.complete)} onToggle={onToggleComplete} />
          {card.title}
        </p>
        <div className="card-meta">
          <span className="card-code">{card.code}</span>
          {card.hasRender && <span className="badge" title="Frame.io render link added"><IconFilm size={14} /></span>}
          {card.counts && card.counts.videos > 0 && <span className="badge" title={`${card.counts.videos} video link${card.counts.videos === 1 ? "" : "s"}`}><IconFilm size={13} /> {card.counts.videos}</span>}
          {card.counts && card.counts.shorts > 0 && <span className="badge" title={`${card.counts.shorts} short${card.counts.shorts === 1 ? "" : "s"}`}><IconShort size={13} /> {card.counts.shorts}</span>}
          {card.counts?.script && <span className="badge" title="Script added"><IconScript size={13} /></span>}
          {card.counts && card.counts.checks[1] > 0 && (
            <span className={`badge badge-check${card.counts.checks[0] === card.counts.checks[1] ? " is-full" : ""}`} title="Checklist items done">
              <IconCheckBox size={13} /> {card.counts.checks[0]}/{card.counts.checks[1]}
            </span>
          )}
          {card.due && (
            <span className={`badge badge-due is-${card.due.state}`} title={card.due.state === "overdue" ? "Overdue" : card.due.state === "soon" ? "Due within a day" : "Due date"}>
              <IconClock size={13} /> {card.due.text}
            </span>
          )}
          {card.daysLeft !== undefined && (
            <span className={`badge badge-time${card.daysLeft <= 3 ? " is-warn" : ""}`} title={`Deleted in ${card.daysLeft} days`}>
              <IconClock size={13} /> D-{String(card.daysLeft).padStart(2, "0")}
            </span>
          )}
          <span className="card-meta-end">
            {card.editingBy && <span className="rec" title={`${card.editingBy} is editing`} />}
            {(card.people ?? []).slice(0, 2).map((p) => (
              <Avatar key={p} name={p} size={22} />
            ))}
          </span>
        </div>
        <SlotPips slots={card.slots} />
      </div>
    </>
  );
  return href ? (
    <Link href={href} className="card" scroll={false}>{body}</Link>
  ) : (
    <div className="card">{body}</div>
  );
}

export function BoardList({ list, cardHref }: { list: ListData; cardHref?: (code: string) => string }) {
  return (
    <section className={`list list-${list.kind}`} aria-label={list.name}>
      <header className="list-head">
        <h3>{list.name}</h3>
        <span className="list-count">{String(list.cards.length).padStart(2, "0")}</span>
        {list.kind === "done" && <span className="list-flag" title="Cards here are deleted 15 days after they arrive">15-day</span>}
        {list.kind === "ready" && <span className="list-flag list-flag-ok" title="Only complete cards can enter">Gate</span>}
        <button type="button" className="icon-btn" aria-label={`${list.name} list actions`}><IconMore size={16} /></button>
      </header>
      <div className="list-cards">
        {list.cards.length === 0 && <p className="list-empty">No cards. Drag one here.</p>}
        {list.cards.map((c) => (
          <CardFace key={c.code} card={c} href={cardHref?.(c.code)} />
        ))}
      </div>
      <button type="button" className="add-card"><IconPlus size={16} /> Add a card</button>
    </section>
  );
}
