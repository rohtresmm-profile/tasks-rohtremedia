import Link from "next/link";
import { TINTS, Wordmark } from "@/components/brand";
import { BoardList, SLOT_NAMES } from "@/components/board/board";
import { SAMPLE_LISTS } from "@/components/board/sample";
import {
  IconArrowRight, IconAudio, IconCheck, IconClock, IconFilm, IconImage, IconLock, IconPeople, IconShield, IconTitle,
} from "@/components/icons";
import { getMe } from "@/lib/auth";

export const metadata = { title: { absolute: "RohTre Tasks · video production boards" } };

const STAGES = [
  { name: "Ideas", text: "Anyone drops a video idea as a card." },
  { name: "Scripting", text: "Titles A, B, C and the script." },
  { name: "Voice-over", text: "The audio file goes in its own slot." },
  { name: "Editing", text: "Thumbnails and the Frame.io render link." },
  { name: "Review", text: "The manager or client approves." },
  { name: "Ready to publish", text: "Only complete cards get in." },
  { name: "Published", text: "Cleaned up 15 days later." },
];

const FEATURES = [
  { icon: <IconTitle size={20} />, title: "A slot for every piece", text: "Titles, thumbnails, description, script, voice-over, render and the copyright check each have their own place on the card. Nothing gets lost in comments." },
  { icon: <IconFilm size={20} />, title: "Links checked on paste", text: "Videos stay on Frame.io. Paste the share link and the card tells you right away if it is short, broken or the wrong site." },
  { icon: <IconShield size={20} />, title: "A gate before publishing", text: "A card cannot reach Ready to publish until the title, thumbnail, description, render and copyright screenshot are all there." },
  { icon: <IconClock size={20} />, title: "Cleans up after itself", text: "Fifteen days after a video is published the whole card is deleted, files and all, with a warning and a Keep button first." },
  { icon: <IconPeople size={20} />, title: "Each person sees their boards", text: "One board per client or channel. Managers, editors and clients only see the boards they were added to." },
  { icon: <IconAudio size={20} />, title: "Live for the whole team", text: "When someone moves a card, everyone sees it move. No refresh, no “which version is this?”." },
];

export default async function Landing() {
  const me = await getMe();
  const heroLists = [SAMPLE_LISTS[1], SAMPLE_LISTS[4], SAMPLE_LISTS[6]];

  return (
    <div className="site">
      <header className="site-nav">
        <Link href="/" className="site-logo" aria-label="RohTre Tasks"><Wordmark /></Link>
        <nav className="site-links" aria-label="Page">
          <a href="#how">How it works</a>
          <a href="#features">Features</a>
        </nav>
        <div className="site-nav-end">
          {me ? (
            <Link href="/boards" className="btn btn-primary">Open your boards <IconArrowRight size={16} /></Link>
          ) : (
            <>
              <Link href="/login" className="btn btn-ghost">Sign in</Link>
              <Link href="/signup" className="btn btn-primary">Join with invite</Link>
            </>
          )}
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="chip"><span className="rec" /> RohTre Media · production</p>
          <h1>Every video, from idea to published, on <mark>one board.</mark></h1>
          <p className="hero-sub">
            RohTre Tasks is where our team plans, makes and ships YouTube videos. One card per video, one place for every
            title, thumbnail and file.
          </p>
          <div className="hero-cta">
            {me ? (
              <Link href="/boards" className="btn btn-primary btn-lg">Open your boards <IconArrowRight size={18} /></Link>
            ) : (
              <>
                <Link href="/login" className="btn btn-primary btn-lg">Sign in <IconArrowRight size={18} /></Link>
                <Link href="/signup" className="btn btn-outline btn-lg">I have an invite code</Link>
              </>
            )}
          </div>
          <p className="hero-note"><IconLock size={14} /> Invite only. Logins are created by the RohTre owner.</p>
        </div>

        <div className="hero-art" aria-hidden="true">
          <div className="hero-board" style={{ "--board": TINTS[0] } as React.CSSProperties}>
            <div className="hero-board-bar">
              <b>TFT Gaming</b><span className="board-code">TFT</span>
            </div>
            <div className="hero-board-lists">
              {heroLists.map((l) => <BoardList key={l.id} list={l} />)}
            </div>
          </div>
          <div className="hero-float">
            <span className="mono-sm">TFT-042 · sections</span>
            <ul>
              {SLOT_NAMES.map((n, i) => (
                <li key={n} className={i < 6 ? "is-ok" : ""}>{i < 6 ? <IconCheck size={13} /> : <i />} {n}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="how" id="how">
        <div className="section-head">
          <p className="kicker">How it works</p>
          <h2>A card moves left to right. That&apos;s the whole system.</h2>
        </div>
        <ol className="stages">
          {STAGES.map((s, i) => (
            <li key={s.name} className={i === 6 ? "is-done" : i === 5 ? "is-gate" : ""}>
              <span className="stage-n">{String(i + 1).padStart(2, "0")}</span>
              <strong>{s.name}</strong>
              <span>{s.text}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="features" id="features">
        <div className="section-head">
          <p className="kicker">Built for our work</p>
          <h2>Only the parts of a task board we actually use, done properly.</h2>
        </div>
        <div className="feature-grid">
          {FEATURES.map((f) => (
            <article key={f.title} className="feature">
              <span className="feature-icon">{f.icon}</span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </article>
          ))}
          <article className="feature feature-wide">
            <span className="feature-icon"><IconImage size={20} /></span>
            <div>
              <h3>Thumbnails side by side</h3>
              <p>Upload A, B and C, compare them like a contact sheet, and mark the one that ships.</p>
            </div>
            <div className="mini-sheet">
              <span style={{ background: "#9d1621" }}>A</span>
              <span style={{ background: "#ffc23d", color: "#1b1722" }} className="is-chosen">B</span>
              <span style={{ background: "#1f4685" }}>C</span>
            </div>
          </article>
        </div>
      </section>

      <section className="cta-band">
        <div>
          <h2>Got an invite code from the owner?</h2>
          <p>Create your login in under a minute and you will land on your boards.</p>
        </div>
        <div className="cta-band-actions">
          <Link href="/signup" className="btn btn-tape btn-lg">Create my login</Link>
          <Link href="/login" className="btn btn-ghost-dark btn-lg">Sign in</Link>
        </div>
      </section>

      <footer className="site-foot">
        <Wordmark />
        <span>© {new Date().getFullYear()} RohTre Media · Internal tool</span>
      </footer>
    </div>
  );
}
