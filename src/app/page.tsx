import Link from "next/link";
import { APP_NAME, COMPANY, LogoMark, Wordmark } from "@/components/brand";
import {
  IconArrowRight, IconAudio, IconCheck, IconClock, IconFilm, IconImage, IconLock, IconPeople, IconScript,
  IconShield, IconText, IconTitle, IconBolt, IconInbox,
} from "@/components/icons";
import { HeroBoard } from "@/components/landing/hero-board";
import { Reveal } from "@/components/reveal";
import { getMe } from "@/lib/auth";

// Landing page, Studio Night (2026-12-16): calm and centred, no intro screen.
// Hero with the live demo board in a window, the seven stages as one quiet
// path, three steps, a bento of what the app does, the card's seven checks,
// then a short call to action.
export const metadata = { title: { absolute: `${APP_NAME} by ${COMPANY} · video production boards` } };

const STAGES = ["Ideas", "Scripting", "Voice-over", "Editing", "Review", "Ready to publish", "Published"];

const STEPS = [
  { n: "01", title: "Drop the idea", text: "Anyone adds a video idea as a card, or sends it to their private Inbox first." },
  { n: "02", title: "Make it, piece by piece", text: "Titles, thumbnails, script, voice-over and the render each go into their own slot." },
  { n: "03", title: "Ship when it is green", text: "Only a card with every section complete can reach Ready to publish." },
];

const SECTIONS = [
  { icon: <IconTitle size={15} />, name: "Titles", note: "A · B · C", on: true },
  { icon: <IconImage size={15} />, name: "Thumbnails", note: "3 options", on: true },
  { icon: <IconText size={15} />, name: "Description", note: "5,000 bytes", on: true },
  { icon: <IconScript size={15} />, name: "Script", note: "1,240 words", on: false },
  { icon: <IconAudio size={15} />, name: "Voice-over", note: "07:52", on: false },
  { icon: <IconFilm size={15} />, name: "Render", note: "Frame.io", on: false },
  { icon: <IconShield size={15} />, name: "Copyright", note: "Screenshot", on: false },
];

export default async function Landing() {
  const me = await getMe();
  const done = SECTIONS.filter((s) => s.on).length;

  return (
    <div className="ln">
      <header className="ln-nav">
        <Link href="/" className="ln-logo" aria-label={`${APP_NAME} home`}><Wordmark by size={30} animated /></Link>
        <nav className="ln-links" aria-label="Page">
          <a href="#how">How it works</a>
          <a href="#features">Features</a>
          <a href="#card">The card</a>
        </nav>
        <div className="ln-nav-end">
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

      <section className="ln-hero">
        <div className="ln-glow" aria-hidden="true" />
        <p className="ln-pill"><span className="ln-dot" /> Internal tool · {COMPANY}</p>
        <h1 className="ln-title">Every video, from idea<br />to upload. <em>Calmly.</em></h1>
        <p className="ln-sub">
          {APP_NAME} is where the RohTre team plans, makes and ships YouTube videos. One card per video,
          one place for every title, thumbnail and file.
        </p>
        <div className="ln-cta">
          {me ? (
            <Link href="/boards" className="btn btn-primary btn-lg">Open your boards <IconArrowRight size={18} /></Link>
          ) : (
            <>
              <Link href="/login" className="btn btn-primary btn-lg">Sign in <IconArrowRight size={18} /></Link>
              <Link href="/signup" className="btn btn-light btn-lg">I have an invite code</Link>
            </>
          )}
        </div>
        <p className="ln-note"><IconLock size={13} /> Invite only. Logins are created by the owner.</p>

        <div className="ln-window">
          <div className="ln-window-bar" aria-hidden="true"><i /><i /><i /><span>rohtrello.rohtremedia.com/b/TFV</span></div>
          <HeroBoard />
        </div>
      </section>

      <section className="ln-path" aria-label="The seven stages">
        <ol>
          {STAGES.map((s, i) => (
            <li key={s}><b>{String(i + 1).padStart(2, "0")}</b>{s}</li>
          ))}
        </ol>
      </section>

      <section className="ln-section" id="how">
        <Reveal className="ln-head">
          <p className="ln-kicker">How it works</p>
          <h2>A card moves left to right. That is the whole system.</h2>
        </Reveal>
        <div className="ln-steps">
          {STEPS.map((s, i) => (
            <Reveal as="article" key={s.n} className="ln-step" delay={i * 90}>
              <span className="ln-step-n">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="ln-section" id="features">
        <Reveal className="ln-head">
          <p className="ln-kicker">Built for our work</p>
          <h2>Only the parts of a task board we use. Done properly.</h2>
        </Reveal>
        <div className="ln-bento">
          <Reveal as="article" className="ln-tile ln-tile-wide">
            <span className="ln-ico"><IconShield size={18} /></span>
            <h3>A gate before publishing</h3>
            <p>Nothing reaches Ready to publish until every required section is there and valid. Links are checked the moment they are pasted.</p>
          </Reveal>
          <Reveal as="article" className="ln-tile" delay={90}>
            <span className="ln-ico"><IconBolt size={18} /></span>
            <h3>Live for the whole team</h3>
            <p>Move a card and everyone sees it move. No refresh.</p>
          </Reveal>
          <Reveal as="article" className="ln-tile" delay={0}>
            <span className="ln-ico"><IconInbox size={18} /></span>
            <h3>A private inbox</h3>
            <p>Catch ideas fast, move them to a board when they are ready.</p>
          </Reveal>
          <Reveal as="article" className="ln-tile" delay={90}>
            <span className="ln-ico"><IconPeople size={18} /></span>
            <h3>Everyone on their boards</h3>
            <p>One board per client or channel. People see only theirs.</p>
          </Reveal>
          <Reveal as="article" className="ln-tile" delay={180}>
            <span className="ln-ico"><IconClock size={18} /></span>
            <h3>Cleans up after itself</h3>
            <p>Fifteen days after publishing, the card and its files go, after a warning.</p>
          </Reveal>
        </div>
      </section>

      <section className="ln-section ln-card-sec" id="card">
        <Reveal className="ln-card-copy">
          <p className="ln-kicker">The card</p>
          <h2>Seven sections. Each one checks itself.</h2>
          <p>Every video card has the same seven sections in the same order. Each turns green when it is complete and valid; the ring on the card shows how far it is.</p>
          <Link href={me ? "/boards" : "/login"} className="btn btn-light">Open a board <IconArrowRight size={16} /></Link>
        </Reveal>
        <Reveal className="ln-card" delay={120}>
          <div className="ln-card-head">
            <span>TFV-042</span>
            <span className="ln-ring" style={{ "--p": done / SECTIONS.length } as React.CSSProperties}><b>{done}/{SECTIONS.length}</b></span>
          </div>
          <p className="ln-card-title">Why everyone is losing with this item</p>
          <ul>
            {SECTIONS.map((s) => (
              <li key={s.name} className={s.on ? "is-on" : ""}>
                <span className="ln-card-ico">{s.icon}</span>
                <span className="ln-card-name">{s.name}</span>
                <span className="ln-card-note">{s.note}</span>
                <span className="ln-card-tick">{s.on && <IconCheck size={12} />}</span>
              </li>
            ))}
          </ul>
        </Reveal>
      </section>

      <Reveal as="section" className="ln-end">
        <LogoMark size={44} />
        <h2>Got an invite code?</h2>
        <p>Create your login in under a minute and land straight on your boards.</p>
        <div className="ln-cta">
          <Link href="/signup" className="btn btn-primary btn-lg">Create my login</Link>
          <Link href="/login" className="btn btn-light btn-lg">Sign in</Link>
        </div>
      </Reveal>

      <footer className="ln-foot">
        <Wordmark by size={24} />
        <span>© {new Date().getFullYear()} {COMPANY} · internal tool · rohtrello.rohtremedia.com</span>
      </footer>
    </div>
  );
}
