import Link from "next/link";
import { APP_NAME, COMPANY, LogoMark, Wordmark } from "@/components/brand";
import {
  IconArrowRight, IconAudio, IconCheck, IconClock, IconComment, IconLock, IconPaperclip, IconPlay, IconSearch, IconSpark,
} from "@/components/icons";
import { Reveal } from "@/components/reveal";
import { LandingNav } from "@/components/landing/motion";
import { getMe } from "@/lib/auth";
import "./landing.css";

// Landing page v5 (2026-12-17), short version: the owner wants about two
// screens, because only RohTre staff see it. Screen 1 is the dark hero
// (rotating last line, floating cards); screen 2 is the live board demo with
// its four notes, then a one-line footer.
export const metadata = { title: { absolute: `${APP_NAME} by ${COMPANY} · the video production board` } };

type MockCard = { title: string; code: string; thumb?: [string, string, string]; tags?: [string, string][]; due?: string; late?: boolean; done: number; who?: string };
const BOARD: { name: string; flag?: string; cards: MockCard[] }[] = [
  { name: "Ideas", cards: [
    { title: "Top 10 hidden details you missed", code: "TFV-051", tags: [["Tier B", "b"]], done: 1 },
    { title: "Budget gaming setup under 500", code: "TFV-052", tags: [["Needs review", "y"]], done: 1, who: "HM" },
  ] },
  { name: "Scripting", cards: [
    { title: "How speedrunners break the game", code: "TFV-047", tags: [["Tier A", "n"], ["High", "o"]], due: "4 Dec", done: 3, who: "TP" },
  ] },
  { name: "Editing", cards: [
    { title: "Best 5 comps after the patch", code: "TFV-044", thumb: ["TOP 5 COMPS", "#1f4685", "#3f73d6"], due: "6 Dec", done: 5, who: "RT" },
  ] },
  { name: "Ready to publish", flag: "Gate", cards: [
    { title: "Season finale highlights", code: "TFV-042", thumb: ["SEASON FINALE", "#2a2a2e", "#d6202a"], tags: [["Tier A", "n"]], done: 7, who: "AV" },
  ] },
];

function Ring({ done, size = 30 }: { done: number; size?: number }) {
  return (
    <span className={`lv-ring${done === 7 ? " is-full" : ""}`} style={{ "--p": done / 7, width: size, height: size } as React.CSSProperties}>
      <b>{done}/7</b>
    </span>
  );
}

const STRIP = ["Titles A · B · C", "Thumbnails", "Script", "Voice-over", "Frame.io render", "Copyright check", "AI title ideas", "Daily digest", "Webhooks", "n8n and agents", "62 templates", "Planner"];

export default async function Landing() {
  const me = await getMe();
  const cta = me ? (
    <Link href="/boards" className="btn btn-primary btn-lg">Open your boards <IconArrowRight size={18} /></Link>
  ) : (
    <>
      <Link href="/login" className="btn btn-primary btn-lg">Sign in <IconArrowRight size={18} /></Link>
      <Link href="/signup" className="btn btn-lg lz-btn-ghost">I have an invite</Link>
    </>
  );

  return (
    <div className="lv lz" id="top">
      <LandingNav>
        <Link href="/" className="lz-logo" aria-label={`${APP_NAME} home`}><Wordmark by size={30} animated /></Link>
        <nav className="lz-links" aria-label="Page">
          <a href="#tour">The board</a>
          <Link href="/developers">Developers</Link>
        </nav>
        <div className="lz-nav-end">
          {me ? (
            <Link href="/boards" className="btn btn-primary btn-sm">Open boards <IconArrowRight size={15} /></Link>
          ) : (
            <Link href="/login" className="btn btn-primary btn-sm">Sign in</Link>
          )}
        </div>
      </LandingNav>

      {/* 1. dark hero: badge, three-line headline with a rotating last word, floating cards */}
      <section className="lz-hero">
        <div className="lz-glow" aria-hidden="true" />
        <div className="lz-float" aria-hidden="true">
          <div className="lz-fc lz-fc-1"><i className="k-n">Tier A</i><b>How speedrunners break the game</b><span className="lz-fc-ring" style={{ "--p": 3 / 7 } as React.CSSProperties} /></div>
          <div className="lz-fc lz-fc-2 lz-fc-thumb" style={{ background: "linear-gradient(135deg,#2a2a2e,#d6202a)" }}>SEASON FINALE</div>
          <div className="lz-fc lz-fc-3"><IconCheck size={13} /> Moved to Editing</div>
          <div className="lz-fc lz-fc-4"><IconAudio size={13} /> voice-over.wav · 07:52</div>
          <div className="lz-fc lz-fc-5"><IconSpark size={13} /> 3 new title ideas</div>
        </div>
        <div className="lz-hero-in">
          <p className="lz-badge"><span className="lz-dot" /> The video production board for YouTube teams</p>
          <h1>
            <span className="lz-line">Every video,</span>
            <span className="lz-line">from first idea</span>
            <span className="lz-line lz-rot">{["upload.", "YouTube.", "published.", "upload."].map((w, i) => <span key={i}>to <em>{w}</em></span>)}</span>
          </h1>
          <p className="lz-lead">{APP_NAME} is {COMPANY}&apos;s own workspace for video. Each video is a card that carries its titles, thumbnails, script, voice-over and render, and moves list by list until it ships.</p>
          <div className="lz-cta">
            {cta}
            <a href="#tour" className="lz-play"><span><IconPlay size={14} /></span> Watch it work</a>
          </div>
          <p className="lz-note"><IconLock size={13} /> Internal tool · invite only</p>
        </div>
        <a href="#tour" className="lz-scroll" aria-label="Scroll to explore"><span /> Scroll to explore</a>
      </section>

      {/* 2. scrolling strip */}
      <div className="lz-strip" aria-hidden="true">
        <div className="lz-strip-track">
          {[...STRIP, ...STRIP].map((s, i) => <span key={i}>{s}<i>✦</i></span>)}
        </div>
      </div>

      {/* 3. the product, live */}
      <section className="lz-tour lv-shot" id="tour" aria-label="What Rohtrello looks like">
        <Reveal className="lz-head">
          <p className="lz-kicker">The product</p>
          <h2>One board. <em>Every stage of every video.</em></h2>
        </Reveal>
        <div className="lv-app" aria-hidden="true">
          <div className="lv-app-top">
            <LogoMark size={20} />
            <b>Rohtrello</b>
            <span className="lv-app-search"><IconSearch size={12} /> Search cards</span>
            <span className="lv-app-create">+ Create</span>
          </div>
          <div className="lv-app-bar">
            <b>TFV Gaming</b><i>TFV</i>
            <span className="lv-app-people"><em>RT</em><em>HM</em><em>TP</em></span>
          </div>
          <div className="lv-app-board">
            {BOARD.map((l, li) => (
              <div key={l.name} className="lv-list">
                {li === 0 && <span className="lv-pin lv-pin-tl">1</span>}
                {li === 3 && <span className="lv-pin lv-pin-tr">4</span>}
                <p className="lv-list-head">{l.name} <small>{l.cards.length}</small>{l.flag && <i>{l.flag}</i>}</p>
                {l.cards.map((c, ci) => (
                  <div key={c.code} className={`lv-card${li === 1 && ci === 0 ? " lv-drag-src" : ""}`}>
                    {li === 1 && ci === 0 && <span className="lv-pin lv-pin-tr">2</span>}
                    {li === 2 && ci === 0 && <span className="lv-pin lv-pin-br">3</span>}
                    {c.thumb && <div className="lv-thumb" style={{ background: `linear-gradient(135deg, ${c.thumb[1]}, ${c.thumb[2]})` }}>{c.thumb[0]}</div>}
                    <div className="lv-card-body">
                      {c.tags && <div className="lv-tags">{c.tags.map(([t, k]) => <i key={t} className={`k-${k}`}>{t}</i>)}</div>}
                      <b>{c.title}</b>
                      <div className="lv-card-foot">
                        {c.due && <span className="lv-due"><IconClock size={11} /> {c.due}</span>}
                        <span className="lv-meta"><IconComment size={11} /> 2</span>
                        <span className="lv-meta"><IconPaperclip size={11} /> 1</span>
                        {c.who && <span className="lv-av">{c.who}</span>}
                      </div>
                      <div className="lv-card-end"><small>{c.code}</small><Ring done={c.done} size={26} /></div>
                    </div>
                  </div>
                ))}
                <p className="lv-add">+ Add a card</p>
              </div>
            ))}
          </div>
          {/* Demo (2026-12-16): a pointer clicks the Scripting card, drags it to
              Editing and drops it; a note confirms the move. Loops; hidden for
              reduced motion and on small screens. */}
          <div className="lv-demo">
            <div className="lv-ghost">
              <div className="lv-tags"><i className="k-n">Tier A</i><i className="k-o">High</i></div>
              <b>How speedrunners break the game</b>
            </div>
            <span className="lv-ripple" />
            <svg className="lv-cursor" width="26" height="26" viewBox="0 0 24 24"><path d="M4 2.5 19.5 12l-6.6 1.6 3.9 7.1-2.6 1.4-3.9-7.1L5.6 19.9Z" fill="#111" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" /></svg>
            <span className="lv-toast"><IconCheck size={13} /> Moved to Editing</span>
          </div>
        </div>
        <ol className="lv-legend">
          <li><b>1</b><span><strong>Lists are production stages.</strong> Ideas, scripting, voice-over, editing, review, ready, published.</span></li>
          <li><b>2</b><span><strong>Each card is one video,</strong> with its thumbnail, labels, due date and who is on it.</span></li>
          <li><b>3</b><span><strong>The ring shows how ready it is:</strong> seven sections, each checked for you.</span></li>
          <li><b>4</b><span><strong>Ready to publish is a gate.</strong> Only a finished card can enter.</span></li>
        </ol>
      </section>

      <footer className="lz-foot lz-foot-short">
        <Wordmark by size={24} />
        <span>© {new Date().getFullYear()} {COMPANY} · internal tool</span>
        <Link href="/developers" className="lz-top">API docs</Link>
      </footer>
    </div>
  );
}
