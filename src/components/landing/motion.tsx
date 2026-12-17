"use client";

// Motion pieces for landing page v5 (2026-12-17, Designli-style):
// - LandingNav: the top bar turns from see-through (over the dark hero) to
//   white with a hairline once the page scrolls.
// - StorySteps: a sticky "01 / 05" counter and progress bar that follow the
//   step currently in the middle of the screen.
// - CountUp: a number counts up the first time it scrolls into view.
// All of them respect "reduce motion" and work without JavaScript (content is
// simply shown).
import { useEffect, useRef, useState } from "react";

export function LandingNav({ children }: { children: React.ReactNode }) {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return <header className={`lz-nav${solid ? " is-solid" : ""}`}>{children}</header>;
}

export type Step = { kicker: string; title: string; text: string; stat: string; statNote: string; visual: React.ReactNode };

export function StorySteps({ steps }: { steps: Step[] }) {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLElement | null)[]>([]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <div className="lz-story">
      <aside className="lz-story-side" aria-hidden="true">
        <p className="lz-count"><b key={active}>{pad(active + 1)}</b> / {pad(steps.length)}</p>
        <div className="lz-bar"><i style={{ transform: `scaleY(${(active + 1) / steps.length})` }} /></div>
        <ol className="lz-story-index">
          {steps.map((s, i) => (
            <li key={s.kicker} className={i === active ? "is-on" : i < active ? "is-past" : ""}>{s.kicker}</li>
          ))}
        </ol>
      </aside>
      <div className="lz-story-steps">
        {steps.map((s, i) => (
          <article
            key={s.kicker}
            data-i={i}
            ref={(el) => { refs.current[i] = el; }}
            className={`lz-step${i === active ? " is-on" : ""}`}
          >
            <div className="lz-step-copy">
              <p className="lz-step-kicker"><span>{pad(i + 1)}</span> {s.kicker}</p>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              <p className="lz-stat"><b>{s.stat}</b><span>{s.statNote}</span></p>
            </div>
            <div className="lz-step-visual" aria-hidden="true">{s.visual}</div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function CountUp({ to, suffix = "" }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [n, setN] = useState(to);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setN(0);
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - t0) / 1200);
        setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.6 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to]);
  return <span ref={ref}>{n}{suffix && <small>{suffix}</small>}</span>;
}
