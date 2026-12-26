"use client";

// The object beside the sign-in form: the Rohtrello mark as a solid block that
// turns slowly, with the parts of a video circling around it. Pure CSS 3D
// (styles: .pb-scene in public.css), no picture and no library. It leans a
// little toward the mouse. Still for people who ask for reduced motion.
import { useEffect, useRef } from "react";
import { IconAudio, IconCheck, IconFilm, IconImage, IconScript, IconTitle } from "@/components/icons";

const DEPTH = 12; // slices that make the block solid
const BAR_DEPTH = 5;
const RINGS = [
  { name: "inner", chips: [["Script", <IconScript key="i" size={16} />], ["Voice-over", <IconAudio key="i" size={16} />], ["Title", <IconTitle key="i" size={16} />]] },
  { name: "outer", chips: [["Thumbnail", <IconImage key="i" size={16} />], ["Final render", <IconFilm key="i" size={16} />], ["Published", <IconCheck key="i" size={16} />]] },
] as const;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const css = (v: Record<string, string | number>) => v as React.CSSProperties;

export function AuthScene() {
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const lean = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        stage.current?.style.setProperty("--lean-y", `${((e.clientX / window.innerWidth - 0.5) * 14).toFixed(2)}deg`);
        stage.current?.style.setProperty("--lean-x", `${((0.5 - e.clientY / window.innerHeight) * 10).toFixed(2)}deg`);
      });
    };
    window.addEventListener("pointermove", lean, { passive: true });
    return () => { cancelAnimationFrame(frame); window.removeEventListener("pointermove", lean); };
  }, []);

  return (
    <div className="pb-scene" aria-hidden="true">
      <div className="pb-stage" ref={stage}>
        <div className="pb-block">
          {range(DEPTH).map((i) => <i key={i} style={css({ "--z": i })} />)}
          {range(3).map((bar) => (
            <div key={bar} className="pb-bar" data-bar={bar + 1}>{range(BAR_DEPTH).map((i) => <i key={i} style={css({ "--z": i })} />)}</div>
          ))}
        </div>
        {RINGS.map((ring) => (
          <div key={ring.name} className="pb-ring" data-ring={ring.name}>
            <i />
            <div className="pb-spin">
              {ring.chips.map(([name, icon], i) => (
                <div key={name} className="pb-chip" style={css({ "--a": `${i * 120}deg` })}><div><span data-done={name === "Published" || undefined}>{icon}{name}</span></div></div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p>Every video, from first idea to <em>published.</em></p>
    </div>
  );
}
