import Link from "next/link";
import { APP_NAME, COMPANY, LogoMark, Wordmark } from "@/components/brand";
import {
  IconArrowRight, IconAudio, IconBulb, IconCheck, IconClock, IconComment, IconFilm, IconImage, IconLock,
  IconPaperclip, IconPeople, IconPlay, IconScript, IconSearch, IconShield, IconText, IconTitle,
} from "@/components/icons";
import { Reveal } from "@/components/reveal";
import { getMe } from "@/lib/auth";

// Landing page v4 (Sage, 2026-12-16). Goal from the owner: a visitor must see
// straight away WHAT Rohtrello is. So the hero says it in one line and shows
// a large, realistic picture of the product (a board of video cards) with
// numbered notes explaining it; then a look inside one card, the path from
// idea to YouTube, and who does what. All mocks are plain HTML with made-up
// data, no screenshots of real boards.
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
    { title: "Season finale highlights", code: "TFV-042", thumb: ["SEASON FINALE", "#7a0008", "#d4000f"], tags: [["Tier A", "n"]], done: 7, who: "AV" },
  ] },
];

const SECTIONS = [
  { icon: <IconTitle size={15} />, name: "Titles", note: "A · B · C", on: true },
  { icon: <IconImage size={15} />, name: "Thumbnails", note: "3 options, one chosen", on: true },
  { icon: <IconText size={15} />, name: "Description", note: "Up to 5,000 bytes", on: true },
  { icon: <IconScript size={15} />, name: "Script", note: "1,240 words", on: true },
  { icon: <IconAudio size={15} />, name: "Voice-over", note: "07:52 audio", on: false },
  { icon: <IconFilm size={15} />, name: "Render", note: "Frame.io link", on: false },
  { icon: <IconShield size={15} />, name: "Copyright check", note: "Screenshot", on: false },
];

const FLOW = [
  { icon: <IconBulb size={18} />, name: "Idea" },
  { icon: <IconScript size={18} />, name: "Script" },
  { icon: <IconAudio size={18} />, name: "Voice-over" },
  { icon: <IconFilm size={18} />, name: "Edit" },
  { icon: <IconPeople size={18} />, name: "Review" },
  { icon: <IconShield size={18} />, name: "Ready" },
  { icon: <IconPlay size={18} />, name: "On YouTube" },
];

const ROLES = [
  { who: "Writers", what: "Add the idea, write titles A, B and C and the script." },
  { who: "Voice artists", what: "Upload the voice-over straight into the card." },
  { who: "Editors", what: "Add thumbnails and the Frame.io render link." },
  { who: "Managers and clients", what: "Review, approve and see what ships this week." },
];

function Ring({ done, size = 30 }: { done: number; size?: number }) {
  return (
    <span className={`lv-ring${done === 7 ? " is-full" : ""}`} style={{ "--p": done / 7, width: size, height: size } as React.CSSProperties}>
      <b>{done}/7</b>
    </span>
  );
}

export default async function Landing() {
  const me = await getMe();
  const cta = me ? (
    <Link href="/boards" className="btn btn-primary btn-lg">Open your boards <IconArrowRight size={18} /></Link>
  ) : (
    <>
      <Link href="/login" className="btn btn-primary btn-lg">Sign in <IconArrowRight size={18} /></Link>
      <Link href="/signup" className="btn btn-light btn-lg">I have an invite</Link>
    </>
  );

  return (
    <div className="lv">
      <header className="lv-nav">
        <Link href="/" className="lv-logo" aria-label={`${APP_NAME} home`}><Wordmark by size={30} animated /></Link>
        <nav className="lv-links" aria-label="Page">
          <a href="#product">The product</a>
          <a href="#card">Inside a card</a>
          <a href="#flow">How a video ships</a>
          <a href="#team">Who uses it</a>
        </nav>
        <div className="lv-nav-end">
          {me ? (
            <Link href="/boards" className="btn btn-primary btn-sm">Open boards <IconArrowRight size={15} /></Link>
          ) : (
            <Link href="/login" className="btn btn-primary btn-sm">Sign in</Link>
          )}
        </div>
      </header>

      {/* 1. say what it is, then show it */}
      <section className="lv-hero">
        <p className="lv-badge"><IconPlay size={13} /> The video production board for YouTube teams</p>
        <h1>Plan, make and ship YouTube videos <span>on one board.</span></h1>
        <p className="lv-lead">
          {APP_NAME} is RohTre Media&apos;s own Trello-style workspace for video. Every video is a card that carries its
          titles, thumbnails, script, voice-over and render, and moves list by list from idea to upload.
        </p>
        <div className="lv-cta">{cta}</div>
        <p className="lv-note"><IconLock size={13} /> Internal tool. Invite only.</p>
      </section>

      <section className="lv-shot" id="product" aria-label="What Rohtrello looks like">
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

      {/* 2. inside a card */}
      <section className="lv-split" id="card">
        <Reveal className="lv-split-copy">
          <p className="lv-kicker">Inside a card</p>
          <h2>Everything one video needs, in one place.</h2>
          <p>Open a card and every piece of the video has its own slot. Each slot checks itself: a short Frame.io link, a missing thumbnail or an empty script is caught straight away.</p>
          <ul className="lv-ticks">
            <li><IconCheck size={14} /> A/B titles and thumbnails, with the chosen pair marked</li>
            <li><IconCheck size={14} /> AI writes title ideas and the description from the script</li>
            <li><IconCheck size={14} /> Comments, checklists and the full history of changes</li>
          </ul>
        </Reveal>
        <Reveal className="lv-open" delay={100}>
          <div className="lv-open-head" aria-hidden="true">
            <span>Scripting</span><small>TFV-047</small><Ring done={4} size={34} />
          </div>
          <p className="lv-open-title">How speedrunners break the game</p>
          <ul className="lv-sections" aria-hidden="true">
            {SECTIONS.map((s) => (
              <li key={s.name} className={s.on ? "is-on" : ""}>
                <span className="lv-sec-ico">{s.icon}</span>
                <span className="lv-sec-name">{s.name}</span>
                <span className="lv-sec-note">{s.note}</span>
                <span className="lv-sec-tick">{s.on && <IconCheck size={11} />}</span>
              </li>
            ))}
          </ul>
        </Reveal>
      </section>

      {/* 3. how a video ships */}
      <section className="lv-flow" id="flow">
        <Reveal className="lv-center">
          <p className="lv-kicker">How a video ships</p>
          <h2>Left to right, from idea to YouTube.</h2>
        </Reveal>
        <ol className="lv-steps">
          {FLOW.map((f, i) => (
            <li key={f.name} style={{ "--i": i } as React.CSSProperties}>
              <span className="lv-step-ico">{f.icon}</span>
              <span>{f.name}</span>
            </li>
          ))}
        </ol>
        <p className="lv-flow-note">Fifteen days after a video is published, the card and its files clean themselves up, after a warning.</p>
      </section>

      {/* 4. who uses it */}
      <section className="lv-team" id="team">
        <Reveal className="lv-center">
          <p className="lv-kicker">Who uses it</p>
          <h2>The whole team, each on their own part.</h2>
        </Reveal>
        <div className="lv-roles">
          {ROLES.map((r, i) => (
            <Reveal as="article" key={r.who} className="lv-role" delay={i * 80}>
              <h3>{r.who}</h3>
              <p>{r.what}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <Reveal as="section" className="lv-end">
        <h2>Ready to open your boards?</h2>
        <p>Sign in with the login the owner created for you, or use your invite code.</p>
        <div className="lv-cta lv-cta-c">{cta}</div>
      </Reveal>

      <footer className="lv-foot">
        <Wordmark by size={24} />
        <span>© {new Date().getFullYear()} {COMPANY} · internal tool · rohtrello.rohtremedia.com</span>
      </footer>
    </div>
  );
}
