// Landing hero: a small board where one card (TFT-042) is dragged from
// Scripting to Review to Published on a loop, with its progress filling
// up and the team's updates popping in. Pure CSS animation (globals.css,
// "HERO BOARD"); it stops for people who ask for reduced motion.
import { Avatar } from "@/components/brand";
import { IconCheck, IconClock, IconFilm } from "@/components/icons";

function Still({ title, code, thumb, done }: { title: string; code: string; thumb?: [string, string, string]; done?: number }) {
  return (
    <div className="hb-card">
      {thumb && <span className="hb-thumb" style={{ background: thumb[0], color: thumb[1] }}>{thumb[2]}</span>}
      <span className="hb-title">{title}</span>
      <span className="hb-meta">
        <em>{code}</em>
        <span className="hb-bar"><i style={{ width: `${((done ?? 0) / 7) * 100}%` }} /></span>
      </span>
    </div>
  );
}

export function HeroBoard() {
  return (
    <div className="hb" aria-hidden="true">
      <div className="hb-top">
        <span className="hb-dots"><i /><i /><i /></span>
        <b>TFT Gaming</b>
        <span className="hb-code">TFT</span>
        <span className="hb-people">
          <Avatar name="Riya Shah" size={22} />
          <Avatar name="Kabir Das" size={22} />
          <Avatar name="Aman Verma" size={22} />
        </span>
      </div>

      <div className="hb-lists">
        <div className="hb-list">
          <p className="hb-head">Scripting <span>02</span></p>
          <div className="hb-slot hb-slot-1">
            {/* the moving card starts here and travels right */}
            <div className="hb-mover">
              <div className="hb-card hb-card-live">
                <span className="hb-thumb hb-thumb-live">STOP BUILDING THIS</span>
                <span className="hb-title">Why everyone is losing with this item</span>
                <span className="hb-meta">
                  <em>TFT-042</em>
                  <IconFilm size={12} className="hb-render" />
                  <span className="hb-days"><IconClock size={11} /> D-15</span>
                  <span className="hb-bar"><i className="hb-fill" /></span>
                </span>
              </div>
              <svg className="hb-cursor" width="22" height="22" viewBox="0 0 24 24">
                <path d="M5 3 19 12l-6.2 1.3L9.6 19 5 3Z" fill="#1b1722" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
              </svg>
            </div>
          </div>
          <Still title="I played only 1-cost units for a week" code="TFT-048" done={2} />
        </div>

        <div className="hb-list">
          <p className="hb-head">Review <span>01</span></p>
          <div className="hb-slot hb-slot-2" />
          <Still title="Best 5 comps after the patch" code="TFT-044" thumb={["#1f4685", "#fff", "TOP 5 COMPS"]} done={5} />
        </div>

        <div className="hb-list hb-list-done">
          <p className="hb-head">Published <span>02</span> <b className="hb-flag">15-day</b></p>
          <div className="hb-slot hb-slot-3" />
          <Still title="Five mistakes that lose games" code="TFT-037" thumb={["#2c2833", "#ffc23d", "5 MISTAKES"]} done={7} />
        </div>
      </div>

      <div className="hb-toast hb-toast-1"><Avatar name="Riya Shah" size={20} /> Riya moved <b>TFT-042</b> to Review</div>
      <div className="hb-toast hb-toast-2"><IconCheck size={14} /> <b>TFT-042</b> published · cleans up in 15 days</div>
    </div>
  );
}
