import Link from "next/link";
import { APP_NAME, COMPANY, Wordmark } from "@/components/brand";
import {
  IconArrowRight, IconAudio, IconBulb, IconCheck, IconClock, IconFilm, IconImage, IconLock, IconPeople, IconScript,
  IconShield, IconText, IconTitle,
} from "@/components/icons";
import { HeroBoard } from "@/components/landing/hero-board";
import { Intro } from "@/components/landing/intro";
import { Reveal } from "@/components/reveal";
import { getMe } from "@/lib/auth";

export const metadata = { title: { absolute: `${APP_NAME} by ${COMPANY} · video production boards` } };

// Each stage has its own colour; the stage lights up in it when the loop reaches it.
const STAGES = [
  { name: "Ideas", text: "Anyone drops a video idea as a card.", who: "Anyone", icon: <IconBulb size={22} />, c: "#f2a900", on: "#1b1722" },
  { name: "Scripting", text: "Titles A, B, C and the full script.", who: "Writer", icon: <IconScript size={22} />, c: "#6d4ad1", on: "#fff" },
  { name: "Voice-over", text: "The audio file goes in its own slot.", who: "Voice artist", icon: <IconAudio size={22} />, c: "#0f7a73", on: "#fff" },
  { name: "Editing", text: "Thumbnails and the Frame.io render link.", who: "Editor", icon: <IconFilm size={22} />, c: "#1f57c9", on: "#fff" },
  { name: "Review", text: "The manager or client approves.", who: "Manager · client", icon: <IconPeople size={22} />, c: "#c2410c", on: "#fff" },
  { name: "Ready", text: "Only complete, checked cards get in.", who: "Gate check", icon: <IconShield size={22} />, c: "#1f8a5b", on: "#fff" },
  { name: "Published", text: "Live on YouTube. Cleaned up 15 days later.", who: "Auto clean-up", icon: <IconClock size={22} />, c: "#e11d2a", on: "#fff" },
];

const FEATURES = [
  { icon: <IconTitle size={20} />, title: "A slot for every piece", text: "Titles, thumbnails, description, script, voice-over, render and copyright check each have their own place." },
  { icon: <IconFilm size={20} />, title: "Links checked on paste", text: "Videos stay on Frame.io. A short or broken share link is caught the moment it is pasted." },
  { icon: <IconShield size={20} />, title: "A gate before publishing", text: "Nothing reaches Ready to publish until every required section is there and valid." },
  { icon: <IconClock size={20} />, title: "Cleans up after itself", text: "Fifteen days after publishing, the whole card and its files are deleted, after a warning." },
  { icon: <IconPeople size={20} />, title: "Everyone on their boards", text: "One board per client or channel. People only see the boards they were added to." },
  { icon: <IconAudio size={20} />, title: "Live for the whole team", text: "When someone moves a card, everyone sees it move. No refresh needed." },
];

const SECTIONS = [
  { icon: <IconTitle size={16} />, name: "Titles", note: "A · B · C" },
  { icon: <IconImage size={16} />, name: "Thumbnails", note: "16:9 · 3 options" },
  { icon: <IconText size={16} />, name: "Description", note: "5,000 bytes" },
  { icon: <IconScript size={16} />, name: "Script", note: "1,240 words" },
  { icon: <IconAudio size={16} />, name: "Voice-over", note: "07:52" },
  { icon: <IconFilm size={16} />, name: "Render", note: "Frame.io" },
  { icon: <IconShield size={16} />, name: "Copyright", note: "Screenshot" },
];


export default async function Landing() {
  const me = await getMe();

  return (
    <div className="site">
      <Intro />
      <header className="site-nav">
        <Link href="/" className="site-logo" aria-label={`${APP_NAME} home`}><Wordmark by size={32} animated /></Link>
        <nav className="site-links" aria-label="Page">
          <a href="#how">How it works</a>
          <a href="#card">The card</a>
          <a href="#features">Features</a>
        </nav>
        <div className="site-nav-end">
          {me ? (
            <Link href="/boards" className="btn btn-primary">Open boards <IconArrowRight size={16} /></Link>
          ) : (
            <>
              <Link href="/login" className="btn btn-ghost">Sign in</Link>
              <Link href="/signup" className="btn btn-primary">Join with invite</Link>
            </>
          )}
        </div>
      </header>

      <section className="hero">
        <div className="hero-bg" aria-hidden="true">
          <span className="float-shape fs-1" />
          <span className="float-shape fs-2" />
          <span className="float-shape fs-3" />
        </div>

        <div className="hero-copy">
          <p className="chip chip-in"><span className="rec" /> {APP_NAME} · by {COMPANY}</p>
          <h1 className="hero-title">
            <span className="line"><span>Every video,</span></span>
            <span className="line"><span>idea to upload,</span></span>
            <span className="line"><span>on <mark>one board.</mark></span></span>
          </h1>
          <p className="hero-sub fade-in" style={{ "--delay": "450ms" } as React.CSSProperties}>
            {APP_NAME} is where the RohTre team plans, makes and ships YouTube videos. One card per video. One place for every title,
            thumbnail and file.
          </p>
          <div className="hero-cta fade-in" style={{ "--delay": "600ms" } as React.CSSProperties}>
            {me ? (
              <Link href="/boards" className="btn btn-primary btn-lg">Open your boards <IconArrowRight size={18} /></Link>
            ) : (
              <>
                <Link href="/login" className="btn btn-primary btn-lg">Sign in <IconArrowRight size={18} /></Link>
                <Link href="/signup" className="btn btn-outline btn-lg">I have an invite code</Link>
              </>
            )}
          </div>
          <p className="hero-note fade-in" style={{ "--delay": "750ms" } as React.CSSProperties}>
            <IconLock size={14} /> Invite only. Logins are created by the owner.
          </p>
        </div>

        <div className="hero-art">
          <span className="bob bob-1" aria-hidden="true" style={{ background: "#ffc23d", color: "#1b1722" }}>B</span>
          <span className="bob bob-2" aria-hidden="true" style={{ background: "#1f4685" }}>C</span>
          <span className="bob-pill bob-3" aria-hidden="true"><IconCheck size={14} /> Frame.io link checked</span>
          <HeroBoard />
        </div>
      </section>

      <section className="how" id="how">
        <Reveal className="section-head">
          <p className="kicker">How it works</p>
          <h2>A card moves left to right. That&apos;s the whole system.</h2>
        </Reveal>
        <ol className="stages">
          {STAGES.map((s, i) => (
            <Reveal as="li" key={s.name} delay={i * 70}>
              <div className="stage" style={{ "--i": i, "--c": s.c, "--on": s.on } as React.CSSProperties}>
                <div className="stage-top">
                  <span className="stage-icon">{s.icon}</span>
                  <span className="stage-n">{String(i + 1).padStart(2, "0")}</span>
                </div>
                <strong>{s.name}</strong>
                <p>{s.text}</p>
                <span className="stage-who">{s.who}</span>
              </div>
            </Reveal>
          ))}
        </ol>
        <div className="stage-rail" aria-hidden="true">
          <span className="stage-rail-line"><i /></span>
          {STAGES.map((s, i) => (
            <span key={s.name} className="stage-dot" style={{ "--i": i, "--c": s.c } as React.CSSProperties} />
          ))}
        </div>
      </section>

      <section className="anatomy" id="card">
        <Reveal className="anatomy-copy">
          <p className="kicker">The card</p>
          <h2>Seven sections. Each one checks itself.</h2>
          <p>
            Every video card has the same seven sections, in the same order. Each turns green when it is complete and valid.
            When all seven are green, the card may go to Ready to publish.
          </p>
          <Link href={me ? "/design" : "/login"} className="btn btn-dark">See a card <IconArrowRight size={16} /></Link>
        </Reveal>
        <Reveal className="anatomy-card" delay={120}>
          <div className="ac-head">
            <span className="ac-code">TFV-042</span>
            <span className="ac-count"><b className="ac-num" /> / 7 ready</span>
          </div>
          <p className="ac-title">Why everyone is losing with this item</p>
          <ul className="ac-list">
            {SECTIONS.map((s, i) => (
              <li key={s.name} style={{ "--i": i } as React.CSSProperties}>
                <span className="ac-icon">{s.icon}</span>
                <span className="ac-name">{s.name}</span>
                <span className="ac-note">{s.note}</span>
                <span className="ac-tick"><IconCheck size={13} /></span>
              </li>
            ))}
          </ul>
          <div className="ac-gate"><span>Ready to publish</span><b>Unlocked</b></div>
        </Reveal>
      </section>

      <section className="features" id="features">
        <Reveal className="section-head">
          <p className="kicker">Built for our work</p>
          <h2>Only the parts of a task board we use. Done properly.</h2>
        </Reveal>
        <div className="feature-grid">
          {FEATURES.map((f, i) => (
            <Reveal as="article" key={f.title} className="feature" delay={(i % 3) * 90}>
              <span className="feature-icon">{f.icon}</span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <Reveal as="section" className="cta-band">
        <div className="cta-stripes" aria-hidden="true" />
        <div className="cta-inner">
          <div>
            <h2>Got an invite code?</h2>
            <p>Create your login in under a minute and land straight on your boards.</p>
          </div>
          <div className="cta-band-actions">
            <Link href="/signup" className="btn btn-tape btn-lg">Create my login</Link>
            <Link href="/login" className="btn btn-ghost-dark btn-lg">Sign in</Link>
          </div>
        </div>
      </Reveal>

      <footer className="site-foot">
        <Wordmark by size={28} />
        <span>© {new Date().getFullYear()} {COMPANY} · internal tool · tasks.rohtremedia.com</span>
      </footer>
    </div>
  );
}
