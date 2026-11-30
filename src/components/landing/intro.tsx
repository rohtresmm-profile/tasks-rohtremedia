// Landing intro: the Rohtrello "R" builds itself piece by piece (tile, board
// column, play button, yellow card), the name appears, then the curtain
// lifts to show the landing page. About 2.6 s, pure CSS (globals.css, "INTRO").
//
// It plays once per browser tab session. The small inline script runs before
// the page paints: if the intro was already seen it marks <html> with
// "intro-seen" (CSS then hides it); otherwise it remembers it and adds the
// mark after the intro has finished. Skipped for reduced motion.
import { APP_NAME, COMPANY } from "@/components/brand";

const SEEN_SCRIPT = `try{var d=document.documentElement;if(sessionStorage.getItem("rt-intro")){d.classList.add("intro-seen")}else{sessionStorage.setItem("rt-intro","1");setTimeout(function(){d.classList.add("intro-seen")},3200)}}catch(e){document.documentElement.classList.add("intro-seen")}`;

export function Intro() {
  const letters = APP_NAME.split("");
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SEEN_SCRIPT }} />
      <div className="intro" aria-hidden="true">
        <div className="intro-stage">
          <svg className="intro-logo" viewBox="0 0 32 32" width="132" height="132">
            <rect className="i-tile" width="32" height="32" rx="9" fill="#e11d2a" />
            <rect className="i-stem" x="7.5" y="7" width="5.5" height="18" rx="2" fill="#fff" />
            <path className="i-play" d="M16 8.2c0-.9 1-1.5 1.8-1l6.3 3.9c.7.5.7 1.5 0 2l-6.3 3.9c-.8.5-1.8-.1-1.8-1Z" fill="#fff" />
            <path className="i-leg" d="M16.4 19.2h3.4c.4 0 .8.2 1 .5l3.6 4.6c.3.4 0 .9-.5.9h-3.4c-.4 0-.8-.2-1-.5l-3.6-4.6c-.3-.4 0-.9.5-.9Z" fill="#ffc23d" />
          </svg>
          <div className="intro-word">
            <b>
              {letters.map((ch, k) => (
                <span key={k} style={{ "--k": k } as React.CSSProperties}>{ch}</span>
              ))}
            </b>
            <small>by {COMPANY}</small>
          </div>
        </div>
        <span className="intro-bar" />
      </div>
    </>
  );
}
