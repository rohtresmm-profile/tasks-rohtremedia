// Board building blocks: the list column and the card front.
// Presentational only. The /design preview feeds them sample data; in phase 3
// the board page feeds them rows from the database.
import Link from "next/link";
import { Avatar } from "@/components/brand";
import { IconCheck, IconCheckBox, IconClock, IconComment, IconEye, IconFilm, IconMore, IconPaperclip, IconPlus, IconRepeat, IconThumb } from "@/components/icons";
import { compactCount } from "@/lib/powerups";
import type { LabelColor } from "@/lib/labels";
import { CardLabels } from "./card-labels";
import { TrashLid } from "./expiry";

export const SLOT_NAMES = ["Titles", "Thumbnails", "Description", "Script", "Audio", "Render", "Copyright"] as const;

export type { LabelColor };
export type Thumb = { bg: string; fg: string; text: string };
export type CardFaceData = {
  code: string; // TFV-042
  title: string;
  labels?: { text: string; color: LabelColor }[];
  thumb?: Thumb; // the chosen thumbnail (a real image from phase 5)
  slots: boolean[]; // 7 entries, true = valid
  people?: string[];
  daysLeft?: number; // the 15-day rule: days until this card is deleted (complete, Done or archived)
  editingBy?: string; // someone has the card open right now
  hasRender?: boolean;
  due?: { text: string; state: "overdue" | "soon" | "later" | "done" }; // due date badge (phase 4.5C)
  complete?: boolean; // phase 4.6: complete tick
  template?: boolean;
  counts?: { attachments: number; checks: [number, number]; comments?: number };
  fields?: { text: string; color: LabelColor; title: string }[]; // phase 4.7B: custom fields shown on the front
  coverImg?: string; // cover image: the uploaded chosen thumbnail, else a YouTube preview
  yt?: { views: number | null; likes: number | null; comments: number | null }; // YouTube stats Power-Up (published cards)
  repeat?: string; // Card repeater Power-Up: "Every Mon at 9 am"
};
export type ListData = { id: string; name: string; kind: "normal" | "ready" | "done"; cards: CardFaceData[] };

/** Progress ring (2026-12-16): one separate, square-ended segment per card
 *  section with a clear gap between them (like a segmented loader). Filled
 *  segments fill in order from the top (3/7 = the first three), running
 *  from the theme's light to deep ring colour; empty ones stay dim. The count
 *  ("3/7") sits in the middle. All green when every section is ready. */
// Colours come from the theme (--ring-from, --ring-to), so each theme tints the ring.
function ringColor(i: number, n: number): string {
  const t = n > 1 ? Math.round((i / (n - 1)) * 100) : 100;
  return `color-mix(in srgb, var(--ring-to, #3b6f57) ${t}%, var(--ring-from, #8fbf9f))`;
}

export function SlotPips({ slots }: { slots: boolean[] }) {
  const done = slots.filter(Boolean).length;
  const n = slots.length || 1;
  const full = done === n;
  const r = 11.5;
  const c = 2 * Math.PI * r;
  const gap = n > 1 ? 3.4 : 0;           // clear gap between segments
  const seg = c / n - gap;
  return (
    <span className={`pring${full ? " is-full" : ""}`} title={`${done} of ${n} sections ready`} role="img" aria-label={`${done} of ${n} sections ready`}>
      <svg viewBox="0 0 30 30" width="30" height="30" aria-hidden="true">
        {slots.map((_, i) => i < done).map((ok, i) => (
          <circle key={SLOT_NAMES[i] ?? i} className={ok ? "on" : ""} cx="15" cy="15" r={r} fill="none" strokeWidth="3.4"
            strokeLinecap="butt" strokeDasharray={`${seg} ${c - seg}`} strokeDashoffset={-((i * c) / n) - gap / 2}
            style={ok ? { stroke: full ? "var(--ok)" : ringColor(i, n) } : undefined} />
        ))}
      </svg>
      <b>{done}<small>/{n}</small></b>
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
export function CompleteTick({ on, onToggle, large = false }: { on: boolean; onToggle?: () => void; large?: boolean }) {
  if (!on && !onToggle) return null;
  const toggle = (e: React.SyntheticEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    // Burst of small rays only when ticking (not on page load, not when un-ticking).
    const el = e.currentTarget;
    if (!on) {
      el.classList.remove("is-burst");
      void el.offsetWidth; // restart the animation on quick repeat clicks
      el.classList.add("is-burst");
      window.setTimeout(() => el.classList.remove("is-burst"), 600);
    }
    onToggle?.();
  };
  return (
    <span
      className={`ct${large ? " ct-lg" : ""}${on ? " is-on" : ""}${onToggle ? "" : " is-static"}`}
      role={onToggle ? "checkbox" : undefined}
      aria-checked={onToggle ? on : undefined}
      aria-label={on ? "Complete" : "Mark complete"}
      title={onToggle ? (on ? "Mark not complete" : "Mark complete") : "Complete"}
      tabIndex={onToggle ? 0 : undefined}
      onClick={onToggle ? toggle : undefined}
      onKeyDown={onToggle ? (e) => { if (e.key === "Enter" || e.key === " ") toggle(e); } : undefined}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <g className="ct-burst">
          <line x1="17" y1="8" x2="20" y2="8" /><line x1="14.36" y1="14.36" x2="16.49" y2="16.49" />
          <line x1="8" y1="17" x2="8" y2="20" /><line x1="1.64" y1="14.36" x2="-0.49" y2="16.49" />
          <line x1="-1" y1="8" x2="-4" y2="8" /><line x1="1.64" y1="1.64" x2="-0.49" y2="-0.49" />
          <line x1="8" y1="-1" x2="8" y2="-4" /><line x1="14.36" y1="1.64" x2="16.49" y2="-0.49" />
        </g>
        <circle cx="8" cy="8" r="6.75" /><path d="m5 8.2 2 2 4-4.4" />
      </svg>
    </span>
  );
}

export function CardFace({ card, href, onToggleComplete }: { card: CardFaceData; href?: string; onToggleComplete?: () => void }) {
  const body = (
    <>
      {card.coverImg
        ? <div className="card-cover">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={card.coverImg} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /></div>
        : card.thumb && <ThumbArt thumb={card.thumb} />}
      <div className="card-body">
        {card.labels && card.labels.length > 0 && <CardLabels labels={card.labels} />}
        {card.template && <span className="card-template">Template</span>}
        <p className={`card-title${card.complete ? " is-complete" : ""}`}>
          <CompleteTick on={Boolean(card.complete)} onToggle={onToggleComplete} />
          {card.title}
        </p>
        {card.fields && card.fields.length > 0 && (
          <div className="cf-badges">
            {card.fields.map((f, i) => {
              // "Priority: High" -> name "Priority", value "High", so every chip reads the same way
              const cut = f.title.indexOf(": ");
              const name = cut > 0 ? f.title.slice(0, cut) : "";
              const value = name && f.text.startsWith(`${name}: `) ? f.text.slice(name.length + 2) : f.text;
              const flag = name && f.text === name; // a ticked checkbox field: just its name
              return (
                <span key={`${f.title}-${i}`} className={`cf-badge lbl lc-${f.color}${f.color === "none" ? " cf-plain" : ""}`} title={f.title}>
                  {flag ? <><IconCheck size={11} /> {name}</> : <>{name && <span className="cf-k">{name}</span>}<span className="cf-v">{value}</span></>}
                </span>
              );
            })}
          </div>
        )}
        {card.yt && (
          <div className="card-yt" aria-label="YouTube stats">
            {([
              ["views", "views", <IconEye key="i" size={13} />, card.yt.views],
              ["likes", "likes", <IconThumb key="i" size={13} />, card.yt.likes],
              ["comments", "comments", <IconComment key="i" size={13} />, card.yt.comments],
            ] as const).map(([k, word, icon, n]) => (
              <span key={k} className={`cy cy-${k}`} title={n == null ? `${word} hidden on YouTube` : `${n.toLocaleString("en-IN")} ${word} on YouTube`}>
                {icon} {n == null ? "–" : compactCount(n)}
              </span>
            ))}
          </div>
        )}
        {(() => {
          const people = card.people ?? [];
          const icons = card.due || card.hasRender || card.daysLeft !== undefined || card.repeat || (card.counts && (card.counts.attachments > 0 || (card.counts.comments ?? 0) > 0 || card.counts.checks[1] > 0));
          if (!icons && people.length === 0 && !card.editingBy) return null;
          return (
            <div className="card-meta">
              {card.due && (
                <span className={`badge badge-due is-${card.due.state}`} title={card.due.state === "overdue" ? "Overdue" : card.due.state === "soon" ? "Due within a day" : "Due date"}>
                  <IconClock size={13} /> {card.due.text}
                </span>
              )}
              {card.counts && card.counts.checks[1] > 0 && (
                <span className={`badge badge-check${card.counts.checks[0] === card.counts.checks[1] ? " is-full" : ""}`} title="Checklist items done">
                  <IconCheckBox size={13} /> {card.counts.checks[0]}/{card.counts.checks[1]}
                </span>
              )}
              {card.counts && card.counts.attachments > 0 && (
                <span className="badge" title={`${card.counts.attachments} attachment${card.counts.attachments === 1 ? "" : "s"}`}><IconPaperclip size={14} /> {card.counts.attachments}</span>
              )}
              {card.counts && (card.counts.comments ?? 0) > 0 && (
                <span className="badge" title={`${card.counts.comments} comment${card.counts.comments === 1 ? "" : "s"}`}><IconComment size={14} /> {card.counts.comments}</span>
              )}
              {card.hasRender && <span className="badge" title="Frame.io render link added"><IconFilm size={14} /></span>}
              {card.repeat && <span className="badge" title={`Repeats: ${card.repeat}`}><IconRepeat size={14} /></span>}
              {card.daysLeft !== undefined && (
                <span suppressHydrationWarning className={`badge badge-time${card.daysLeft <= 3 ? " is-warn" : ""}`} title={card.daysLeft === 0 ? "Deleted today by the 15-day rule, with its files, comments and activity" : `Deleted in ${card.daysLeft} day${card.daysLeft === 1 ? "" : "s"} by the 15-day rule, with its files, comments and activity`}>
                  <TrashLid size={14} /> {card.daysLeft === 0 ? "today" : `${card.daysLeft}d`}
                </span>
              )}
              <span className="card-meta-end" title={people.length ? `On this card: ${people.join(", ")}` : undefined}>
                {card.editingBy && <span className="rec" title={`${card.editingBy} is editing`} />}
                {people.slice(0, people.length > 3 ? 2 : 3).map((p) => <Avatar key={p} name={p} size={26} />)}
                {people.length > 3 && <span className="card-more">+{people.length - 2}</span>}
              </span>
            </div>
          );
        })()}
        <div className="card-track">
          <span className="card-code">{card.code}</span>
          <SlotPips slots={card.slots} />
        </div>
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
        {list.cards.length > 0 && <span className="list-count">{list.cards.length}</span>}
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
