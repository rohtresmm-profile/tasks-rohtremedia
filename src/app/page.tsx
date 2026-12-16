import Link from "next/link";
import { APP_NAME, COMPANY, LogoMark, Wordmark } from "@/components/brand";
import {
  IconArrowRight, IconAudio, IconCalendar, IconCheck, IconFilm, IconImage, IconInbox, IconLock, IconScript,
  IconShield, IconText, IconTitle,
} from "@/components/icons";
import { Reveal } from "@/components/reveal";
import { getMe } from "@/lib/auth";

// Landing page v3 (Sage, 2026-12-16). Pattern from the UI UX Pro Max skill:
// "Product demo + features": a framed sage hero with the copy on the left and
// a calm product mock (one card, drawn in HTML) on the right, a row of plain
// facts, then one feature per row with its own small mock, and a closing panel.
// No intro screen, no busy animated board.
export const metadata = { title: { absolute: `${APP_NAME} by ${COMPANY} · video production boards` } };

const SECTIONS = [
  { icon: <IconTitle size={14} />, name: "Titles", note: "A · B · C", on: true },
  { icon: <IconImage size={14} />, name: "Thumbnails", note: "3 options", on: true },
  { icon: <IconText size={14} />, name: "Description", note: "Ready", on: true },
  { icon: <IconScript size={14} />, name: "Script", note: "1,240 words", on: false },
  { icon: <IconAudio size={14} />, name: "Voice-over", note: "07:52", on: false },
  { icon: <IconFilm size={14} />, name: "Render", note: "Frame.io", on: false },
  { icon: <IconShield size={14} />, name: "Copyright", note: "Screenshot", on: false },
];

const FACTS = [
  { big: "1", small: "card for every video" },
  { big: "7", small: "sections that check themselves" },
  { big: "0", small: "refreshes: the board is live" },
  { big: "15", small: "days, then it cleans itself up" },
];

const LISTS = [
  { name: "Scripting", cards: ["Best 5 comps after the patch"] },
  { name: "Review", cards: ["Why everyone is losing", "Shorts: funniest fail"] },
  { name: "Ready to publish", cards: ["Season finale highlights"] },
];

export default async function Landing() {
  const me = await getMe();
  const done = SECTIONS.filter((s) => s.on).length;

  return (
    <div className="lx">
      <header className="lx-nav">
        <Link href="/" className="lx-logo" aria-label={`${APP_NAME} home`}><Wordmark by size={30} animated /></Link>
        <nav className="lx-links" aria-label="Page">
          <a href="#board">The board</a>
          <a href="#card">The card</a>
          <a href="#inbox">Inbox and planner</a>
        </nav>
        <div className="lx-nav-end">
          {me ? (
            <Link href="/boards" className="btn btn-primary btn-sm">Open boards <IconArrowRight size={15} /></Link>
          ) : (
            <>
              <Link href="/login" className="btn btn-ghost btn-sm">Sign in</Link>
              <Link href="/signup" className="btn btn-primary btn-sm">Join with invite</Link>
            </>
          )}
        </div>
      </header>

      {/* hero: one framed sage panel */}
      <section className="lx-hero">
        <div className="lx-hero-copy">
          <p className="lx-eyebrow"><span /> {APP_NAME} · {COMPANY}</p>
          <h1>The calm way to make <em>every video.</em></h1>
          <p className="lx-lead">
            Plan, make and ship YouTube videos as a team. One card per video holds every title, thumbnail,
            script and file, and it tells you when it is ready.
          </p>
          <div className="lx-cta">
            {me ? (
              <Link href="/boards" className="btn btn-primary btn-lg">Open your boards <IconArrowRight size={18} /></Link>
            ) : (
              <>
                <Link href="/login" className="btn btn-primary btn-lg">Sign in <IconArrowRight size={18} /></Link>
                <Link href="/signup" className="btn btn-light btn-lg">I have an invite</Link>
              </>
            )}
          </div>
          <p className="lx-note"><IconLock size={13} /> Invite only. Logins are created by the owner.</p>
        </div>

        <div className="lx-hero-art" aria-hidden="true">
          <div className="lx-mock-card">
            <div className="lx-mock-thumb"><span>SEASON FINALE</span></div>
            <div className="lx-mock-body">
              <div className="lx-mock-tags"><i className="t1">Tier A</i><i className="t2">Priority High</i></div>
              <b>Season finale highlights</b>
              <div className="lx-mock-foot">
                <span className="lx-chip"><IconCalendar size={12} /> 28 Nov</span>
                <span className="lx-ring" style={{ "--p": done / SECTIONS.length } as React.CSSProperties}><b>{done}/7</b></span>
              </div>
            </div>
          </div>
          <div className="lx-float lx-float-1"><IconCheck size={13} /> Frame.io link checked</div>
          <div className="lx-float lx-float-2"><span className="lx-dot" /> Moved to Review by Harshil</div>
        </div>
      </section>

      {/* plain facts */}
      <section className="lx-facts" aria-label="Rohtrello in numbers">
        {FACTS.map((f) => (
          <div key={f.small} className="lx-fact"><b>{f.big}</b><span>{f.small}</span></div>
        ))}
      </section>

      {/* feature rows */}
      <section className="lx-row" id="board">
        <Reveal className="lx-row-copy">
          <p className="lx-kicker">The board</p>
          <h2>A card moves left to right. That is the whole system.</h2>
          <p>Ideas, scripting, voice-over, editing, review, ready, published. Everyone sees the same board, live, and only the people added to a board can open it.</p>
        </Reveal>
        <Reveal className="lx-row-art" delay={100}>
          <div className="lx-mini-board" aria-hidden="true">
            {LISTS.map((l) => (
              <div key={l.name} className="lx-mini-list">
                <p>{l.name}</p>
                {l.cards.map((c) => <span key={c}>{c}</span>)}
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      <section className="lx-row lx-row-flip" id="card">
        <Reveal className="lx-row-copy">
          <p className="lx-kicker">The card</p>
          <h2>Seven sections. Each one checks itself.</h2>
          <p>Every card has the same seven sections in the same order. Each turns green when it is complete and valid, and nothing reaches Ready to publish until all seven are.</p>
        </Reveal>
        <Reveal className="lx-row-art" delay={100}>
          <ul className="lx-checks" aria-hidden="true">
            {SECTIONS.map((s) => (
              <li key={s.name} className={s.on ? "is-on" : ""}>
                <span className="lx-checks-ico">{s.icon}</span>
                <span className="lx-checks-name">{s.name}</span>
                <span className="lx-checks-note">{s.note}</span>
                <span className="lx-checks-tick">{s.on && <IconCheck size={11} />}</span>
              </li>
            ))}
          </ul>
        </Reveal>
      </section>

      <section className="lx-row" id="inbox">
        <Reveal className="lx-row-copy">
          <p className="lx-kicker">Inbox and planner</p>
          <h2>Catch ideas fast. See every due date at once.</h2>
          <p>Your private inbox holds ideas until they are ready for a board. The planner shows due dates from every board on one calendar; drag a card to move its date.</p>
        </Reveal>
        <Reveal className="lx-row-art" delay={100}>
          <div className="lx-mini-cal" aria-hidden="true">
            <div className="lx-mini-inbox"><IconInbox size={14} /> Idea: patch notes in 60 seconds</div>
            <div className="lx-cal-grid">
              {Array.from({ length: 14 }, (_, i) => (
                <span key={i} className={i === 3 ? "has has-1" : i === 8 ? "has has-2" : i === 11 ? "has has-3" : ""}>{i + 1}</span>
              ))}
            </div>
          </div>
        </Reveal>
      </section>

      {/* closing panel */}
      <Reveal as="section" className="lx-end">
        <LogoMark size={40} />
        <h2>Got an invite code?</h2>
        <p>Create your login in under a minute and land straight on your boards.</p>
        <div className="lx-cta lx-cta-center">
          <Link href="/signup" className="btn btn-primary btn-lg">Create my login</Link>
          <Link href="/login" className="btn btn-light btn-lg">Sign in</Link>
        </div>
      </Reveal>

      <footer className="lx-foot">
        <Wordmark by size={24} />
        <span>© {new Date().getFullYear()} {COMPANY} · internal tool · rohtrello.rohtremedia.com</span>
      </footer>
    </div>
  );
}
