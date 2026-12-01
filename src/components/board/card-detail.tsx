// The back of a card (opened card). Presentational: the /design preview shows
// it with sample data; phases 3 to 6 wire each section to the database.
import Link from "next/link";
import { Avatar } from "@/components/brand";
import {
  IconAlert, IconArchive, IconAudio, IconCheck, IconClose, IconFilm, IconImage, IconKeep,
  IconMove, IconScript, IconShield, IconText, IconTitle, IconZip,
} from "@/components/icons";
import { SLOT_NAMES, ThumbArt, type CardFaceData, type ListData } from "./board";

const SAMPLE_TITLES = (title: string) => [
  { opt: "A", text: title },
  { opt: "B", text: `${title.split(" ").slice(0, 4).join(" ")}, explained` },
  { opt: "C", text: "" },
];

export function CardDetail({ card, list, closeHref }: { card: CardFaceData; list: ListData; closeHref: string }) {
  const thumbs = card.thumb
    ? [
        { opt: "A", t: card.thumb },
        { opt: "B", t: { bg: "#efebe4", fg: card.thumb.bg, text: card.thumb.text } },
        { opt: "C", t: null },
      ]
    : [{ opt: "A", t: null }, { opt: "B", t: null }, { opt: "C", t: null }];

  return (
    <div className="modal-wrap">
      <Link href={closeHref} className="modal-scrim" aria-label="Close card" scroll={false} />
      <article className="modal" role="dialog" aria-modal="true" aria-labelledby="card-title">
        {card.thumb && (
          <div className="modal-cover" style={{ background: card.thumb.bg }}>
            <span style={{ color: card.thumb.fg }}>{card.thumb.text}</span>
          </div>
        )}
        <Link href={closeHref} className="modal-close icon-btn" aria-label="Close card" scroll={false}><IconClose size={18} /></Link>

        <header className="modal-head">
          <span className="card-code">{card.code}</span>
          <h2 id="card-title">{card.title}</h2>
          <p>in list <b>{list.name}</b></p>
        </header>

        {card.daysLeft !== undefined && (
          <div className="expiry-bar">
            <IconAlert size={16} />
            <span>This card, its files, text, links, comments and activity are deleted in <b>{card.daysLeft} days</b>.</span>
            <button type="button" className="btn btn-light btn-sm"><IconKeep size={14} /> Keep 15 more days</button>
          </div>
        )}

        <div className="slot-strip" aria-label="Sections">
          {SLOT_NAMES.map((name, i) => (
            <span key={name} className={`slot-chip ${card.slots[i] ? "is-ok" : ""}`}>
              {card.slots[i] ? <IconCheck size={13} /> : <i />} {name}
            </span>
          ))}
        </div>

        <div className="modal-grid">
          <div className="modal-main">
            <Section icon={<IconTitle size={18} />} title="Titles" note="Pick one. Up to 100 characters, no < or >.">
              <div className="title-opts">
                {SAMPLE_TITLES(card.title).map((t, i) => (
                  <label key={t.opt} className={`title-opt${i === 0 ? " is-chosen" : ""}`}>
                    <input type="radio" name="chosen-title" defaultChecked={i === 0} />
                    <span className="opt">{t.opt}</span>
                    <span className="title-text">{t.text || <em>Empty</em>}</span>
                    <span className="counter">{t.text.length}/100</span>
                  </label>
                ))}
              </div>
            </Section>

            <Section icon={<IconImage size={18} />} title="Thumbnails" note="JPG or PNG · at least 640 px wide · 16:9 · up to 10 MB">
              <div className="contact-sheet">
                {thumbs.map((x, i) =>
                  x.t ? (
                    <div key={x.opt} className={`sheet-cell${i === 0 ? " is-chosen" : ""}`}>
                      <ThumbArt thumb={x.t} label={x.opt} />
                    </div>
                  ) : (
                    <button key={x.opt} type="button" className="sheet-cell sheet-empty">
                      <span className="opt">{x.opt}</span>
                      Drop image
                    </button>
                  ),
                )}
              </div>
            </Section>

            <Section icon={<IconText size={18} />} title="Description" note="612 / 5,000 bytes">
              <div className="textbox">
                In this video we look at the item everyone builds and why it quietly loses games. Timestamps below,
                and the full comp list is pinned in the comments…
              </div>
            </Section>

            <Section icon={<IconScript size={18} />} title="Script" note="1,240 words · about 8 min read">
              <div className="textbox textbox-script">
                <p>Cold open: show the losing board for three seconds, no music. Then: “Everyone is building this item. Here is why it is
                  costing you placements.”</p>
                <button type="button" className="btn-link">Open full script</button>
              </div>
            </Section>

            <Section icon={<IconAudio size={18} />} title="Voice-over" note="MP3, WAV or M4A · up to 30 MB">
              {card.slots[4] ? (
                <div className="audio">
                  <span className="wave" aria-hidden="true">
                    {Array.from({ length: 48 }, (_, i) => (
                      <i key={i} style={{ height: `${20 + ((i * 37) % 70)}%` }} />
                    ))}
                  </span>
                  <span className="mono-sm">voiceover_v2.mp3 · 18.4 MB · 07:52</span>
                </div>
              ) : (
                <button type="button" className="dropzone">Drop the voice-over file here</button>
              )}
            </Section>

            <Section icon={<IconFilm size={18} />} title="Final render (Frame.io)" note="Paste the full share link">
              {card.hasRender ? (
                <div className="link-field is-ok">
                  <IconCheck size={16} />
                  <span>Frame.io share link · checked</span>
                  <button type="button" className="btn-link">Open</button>
                </div>
              ) : (
                <>
                  <div className="link-field is-bad"><span className="mono-sm">https://f.io/abc</span></div>
                  <p className="field-msg">Link too short: paste the full Frame.io share link, otherwise it can&apos;t be posted.</p>
                </>
              )}
            </Section>

            <Section icon={<IconShield size={18} />} title="Copyright check" note="Screenshot. Needed before Ready to publish.">
              {card.slots[6] ? (
                <div className="shot"><IconImage size={18} /> copyright_check.png · 412 KB</div>
              ) : (
                <button type="button" className="dropzone">Drop the copyright screenshot here</button>
              )}
            </Section>
          </div>

          <aside className="modal-side">
            <p className="side-label">Members</p>
            <div className="side-people">
              {(card.people ?? []).map((p) => <Avatar key={p} name={p} size={28} />)}
              <button type="button" className="icon-btn icon-btn-soft" aria-label="Add member">+</button>
            </div>
            <p className="side-label">Actions</p>
            <button type="button" className="side-action"><IconMove size={16} /> Move</button>
            <button type="button" className="side-action"><IconZip size={16} /> Download ZIP</button>
            <button type="button" className="side-action"><IconKeep size={16} /> Keep 15 more days</button>
            <button type="button" className="side-action"><IconArchive size={16} /> Archive</button>

            <p className="side-label">Activity</p>
            <ol className="activity">
              <li><b>Riya</b> moved this card to {list.name}<time>2 h ago</time></li>
              <li><b>Kabir</b> added thumbnail A<time>Yesterday</time></li>
              <li><b>Aman</b> created this card<time>28 Nov</time></li>
            </ol>
          </aside>
        </div>
      </article>
    </div>
  );
}

function Section({ icon, title, note, children }: { icon: React.ReactNode; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="bay">
      <header className="bay-head">
        <span className="bay-icon">{icon}</span>
        <h3>{title}</h3>
        {note && <span className="bay-note">{note}</span>}
      </header>
      {children}
    </section>
  );
}
