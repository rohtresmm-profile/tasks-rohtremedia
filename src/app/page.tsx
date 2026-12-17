import Link from "next/link";
import { APP_NAME, COMPANY, LogoMark, Wordmark } from "@/components/brand";
import {
  IconArrowRight, IconAudio, IconBell, IconBolt, IconCheck, IconClock, IconComment, IconFilm, IconImage, IconLock,
  IconPaperclip, IconPeople, IconPlay, IconScript, IconSearch, IconShield, IconSpark, IconTitle, IconBoards,
} from "@/components/icons";
import { Reveal } from "@/components/reveal";
import { CountUp, LandingNav, StorySteps, type Step } from "@/components/landing/motion";
import { getMe } from "@/lib/auth";
import "./landing.css";

// Landing page v5 (2026-12-17). Owner asked for a motion-rich page in the
// style of designli.co, in our own colours and fonts: dark hero with a big
// three-line headline and a rotating last word, floating video cards, a
// scrolling feature strip, the live board demo, a scroll-driven "01 / 05"
// story of one video, feature rows that react on hover, a dark band of
// counting numbers, the team, a closing call to action and a full footer.
// All mocks are plain HTML with made-up data, no screenshots of real boards.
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

const FEATURES = [
  { icon: <IconBoards size={20} />, name: "Boards that move like your pipeline", text: "One list per stage, one card per video. Drag a card right when the work is done.", href: "#tour" },
  { icon: <IconSpark size={20} />, name: "AI that writes the boring parts", text: "Title ideas, A/B options and the description, drafted from the script.", href: "#story" },
  { icon: <IconBell size={20} />, name: "A daily digest in every inbox", text: "Each morning, everyone sees what is due, late or waiting on them.", href: "#numbers" },
  { icon: <IconBolt size={20} />, name: "An open API for your automations", text: "Keys, webhooks and a Trello-style API for n8n, Python agents and upload bots.", href: "/developers" },
  { icon: <IconPeople size={20} />, name: "Roles for the whole team", text: "Writers, voice artists, editors and managers each see their own part.", href: "#team" },
];

const ROLES = [
  { who: "Writers", what: "Add the idea, write titles A, B and C and the script.", ico: <IconScript size={18} /> },
  { who: "Voice artists", what: "Upload the voice-over straight into the card.", ico: <IconAudio size={18} /> },
  { who: "Editors", what: "Add thumbnails and the Frame.io render link.", ico: <IconFilm size={18} /> },
  { who: "Managers and clients", what: "Review, approve and see what ships this week.", ico: <IconShield size={18} /> },
];

function StepVisual({ kind }: { kind: number }) {
  if (kind === 0) return (
    <div className="lz-vis lz-vis-idea">
      <p className="lz-vis-head">Ideas <small>3</small></p>
      {["Top 10 hidden details you missed", "Budget gaming setup under 500", "How speedrunners break the game"].map((t, i) => (
        <div key={t} className="lz-mini" style={{ "--i": i } as React.CSSProperties}><i className={`k-${["b", "y", "n"][i]}`}>{["Tier B", "Review", "Tier A"][i]}</i><b>{t}</b></div>
      ))}
    </div>
  );
  if (kind === 1) return (
    <div className="lz-vis lz-vis-titles">
      <p className="lz-vis-head"><IconTitle size={14} /> Titles</p>
      {["How speedrunners break the game", "The glitch that broke a world record", "Speedrunners found a hole in reality"].map((t, i) => (
        <div key={t} className={`lz-opt${i === 1 ? " is-pick" : ""}`} style={{ "--i": i } as React.CSSProperties}><span>{"ABC"[i]}</span>{t}{i === 1 && <em><IconCheck size={11} /> chosen</em>}</div>
      ))}
      <p className="lz-ai"><IconSpark size={13} /> AI drafted 3 more from the script</p>
    </div>
  );
  if (kind === 2) return (
    <div className="lz-vis lz-vis-audio">
      <p className="lz-vis-head"><IconAudio size={14} /> voice-over_final.wav <small>07:52</small></p>
      <div className="lz-wave">{Array.from({ length: 42 }, (_, i) => <i key={i} style={{ "--h": (0.25 + Math.abs(Math.sin(i * 1.7)) * 0.75).toFixed(2), "--i": i } as React.CSSProperties} />)}</div>
      <p className="lz-vis-foot"><IconPlay size={12} /> Uploaded by the voice artist · checked</p>
    </div>
  );
  if (kind === 3) return (
    <div className="lz-vis lz-vis-thumbs">
      <p className="lz-vis-head"><IconImage size={14} /> Thumbnails</p>
      <div className="lz-thumbs">
        {[["#1f4685", "#3f73d6", "SPEED"], ["#2a2a2e", "#d6202a", "GLITCH"], ["#3b2a6b", "#8a5cf6", "RECORD"]].map(([a, b, t], i) => (
          <div key={t} className={`lz-thumb${i === 1 ? " is-pick" : ""}`} style={{ background: `linear-gradient(135deg, ${a}, ${b})`, "--i": i } as React.CSSProperties}>{t}</div>
        ))}
      </div>
      <p className="lz-vis-foot"><IconFilm size={12} /> Render on Frame.io · link checked</p>
    </div>
  );
  return (
    <div className="lz-vis lz-vis-ship">
      <span className="lz-ring-box"><span className="lz-big-ring" /><b>7/7</b></span>
      <p className="lz-ship-title">Season finale highlights</p>
      <p className="lz-gate"><IconShield size={13} /> Passed the gate · Ready to publish</p>
    </div>
  );
}

const STEPS: Step[] = [
  { kicker: "Idea", title: "Every video starts as one card.", text: "Drop the idea into the Ideas list, tag its tier and priority, and it has a home from day one.", stat: "1 card", statNote: "per video, start to finish", visual: <StepVisual kind={0} /> },
  { kicker: "Script", title: "Titles, script and description in their own slots.", text: "Write titles A, B and C, mark the winner, and let AI draft more options and the description from the script.", stat: "A · B · C", statNote: "titles tested, one chosen", visual: <StepVisual kind={1} /> },
  { kicker: "Voice-over", title: "The voice artist uploads straight into the card.", text: "No more hunting through chats and drives. The audio lives next to the script it belongs to.", stat: "0 lost files", statNote: "everything stays on the card", visual: <StepVisual kind={2} /> },
  { kicker: "Edit", title: "Thumbnails and the render, side by side.", text: "Editors add thumbnail options and the Frame.io link. A short or broken link is caught straight away.", stat: "3 thumbnails", statNote: "compared, one picked", visual: <StepVisual kind={3} /> },
  { kicker: "Ship", title: "Only a finished video can reach Ready.", text: "Seven sections, each checked. When the ring is full the card passes the gate and goes out to YouTube.", stat: "7/7", statNote: "sections checked before upload", visual: <StepVisual kind={4} /> },
];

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
          <a href="#tour">The product</a>
          <a href="#story">How a video ships</a>
          <a href="#features">Features</a>
          <a href="#team">Who uses it</a>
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

      {/* 4. scroll story: 01 / 05 */}
      <section className="lz-story-wrap" id="story">
        <Reveal className="lz-head">
          <p className="lz-kicker">How a video ships</p>
          <h2>Follow one video, <em>idea to upload.</em></h2>
        </Reveal>
        <StorySteps steps={STEPS} />
      </section>

      {/* 5. feature rows */}
      <section className="lz-features" id="features">
        <Reveal className="lz-head lz-head-row">
          <div>
            <p className="lz-kicker">Features</p>
            <h2>Built for the way <em>video teams work.</em></h2>
          </div>
          <Link href="/developers" className="lz-link">Read the API docs <IconArrowRight size={15} /></Link>
        </Reveal>
        <ul className="lz-rows">
          {FEATURES.map((f, i) => (
            <Reveal as="li" key={f.name} delay={i * 60}>
              <a href={f.href} className="lz-row">
                <span className="lz-row-n">{String(i + 1).padStart(2, "0")}</span>
                <span className="lz-row-ico">{f.icon}</span>
                <span className="lz-row-name">{f.name}</span>
                <span className="lz-row-text">{f.text}</span>
                <span className="lz-row-go"><IconArrowRight size={18} /></span>
              </a>
            </Reveal>
          ))}
        </ul>
      </section>

      {/* 6. dark numbers band */}
      <section className="lz-numbers" id="numbers">
        <Reveal className="lz-num-head">
          <h2>From idea to YouTube <em>in one place.</em></h2>
          <p>No scattered chats, drives and spreadsheets. The card is the single source of truth for each video.</p>
        </Reveal>
        <div className="lz-num-grid">
          {[[7, "", "production stages, left to right"], [7, "", "sections checked on every card"], [62, "", "ready-made board templates"], [15, "days", "after publishing, files clean up"]].map(([n, s, t], i) => (
            <Reveal key={String(t)} className="lz-num" delay={i * 80}>
              <b><CountUp to={n as number} suffix={s as string} /></b>
              <span>{t}</span>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 7. who uses it */}
      <section className="lz-team" id="team">
        <Reveal className="lz-head">
          <p className="lz-kicker">Who uses it</p>
          <h2>The whole team, <em>each on their own part.</em></h2>
        </Reveal>
        <div className="lz-roles">
          {ROLES.map((r, i) => (
            <Reveal as="article" key={r.who} className="lz-role" delay={i * 80}>
              <span className="lz-role-ico">{r.ico}</span>
              <h3>{r.who}</h3>
              <p>{r.what}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 8. closing call to action */}
      <section className="lz-end-wrap">
        <Reveal className="lz-end">
          <div className="lz-end-glow" aria-hidden="true" />
          <p className="lz-kicker">Ready when you are</p>
          <h2>Open your boards and <em>ship the next video.</em></h2>
          <p>Sign in with the login the owner created for you, or use your invite code.</p>
          <div className="lz-cta">{cta}</div>
        </Reveal>
      </section>

      <footer className="lz-foot">
        <div className="lz-foot-top">
          <div className="lz-foot-brand">
            <Wordmark by size={28} />
            <p>The video production board for {COMPANY}&apos;s YouTube teams.</p>
          </div>
          <nav className="lz-foot-cols" aria-label="Footer">
            <div><p>Product</p><a href="#tour">The board</a><a href="#story">How a video ships</a><a href="#features">Features</a></div>
            <div><p>Team</p><a href="#team">Who uses it</a><Link href="/login">Sign in</Link><Link href="/signup">Use an invite</Link></div>
            <div><p>Developers</p><Link href="/developers">API docs</Link><Link href="/developers#webhooks">Webhooks</Link></div>
            <div><p>Company</p><a href="https://rohtremedia.com" target="_blank" rel="noreferrer">{COMPANY}</a></div>
          </nav>
        </div>
        <div className="lz-foot-bottom">
          <span>© {new Date().getFullYear()} {COMPANY} · internal tool · rohtrello.rohtremedia.com</span>
          <a href="#top" className="lz-top">Back to top ↑</a>
        </div>
      </footer>
    </div>
  );
}
