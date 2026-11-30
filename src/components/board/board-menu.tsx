"use client";

// Board menu (the "⋯" in the board bar): a side panel like Trello's, with
// "Change background": colours, gradients, our own patterns, and a custom
// colour or two-colour gradient. Clicking a choice shows it at once and saves
// it; only managers and admins can save (the database checks again).
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { setBoardBackground } from "@/app/(app)/b/actions";
import { IconClose, IconMore, IconPalette } from "@/components/icons";
import { BG_COLORS, BG_GRADIENTS, BG_PATTERNS, boardBg, type BgPreset } from "@/lib/board-bg";

type Props = { boardId: string; code: string; background: string | null; canManage: boolean };

/** Shows a background on the open board right away (before the save finishes). */
function preview(css: string) {
  document.querySelector<HTMLElement>(".board-page")?.style.setProperty("--board", css);
}

export function BoardMenu({ boardId, code, background, canManage }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  // custom maker
  const [mode, setMode] = useState<"color" | "gradient">("gradient");
  const [a, setA] = useState("#e11d2a");
  const [b, setB] = useState("#4a2f86");
  const [deg, setDeg] = useState(135);
  const customToken = mode === "color" ? `c:${a}` : `g:${a},${b},${deg}`;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function choose(token: string | null) {
    setError("");
    preview(boardBg(token, code));
    start(async () => {
      const r = await setBoardBackground(boardId, token);
      if (!r.ok) {
        setError(r.error);
        preview(boardBg(background, code));
      }
      router.refresh();
    });
  }

  const Swatches = ({ items }: { items: BgPreset[] }) => (
    <div className="swatches">
      {items.map((p) => (
        <button
          key={p.id}
          type="button"
          className={`swatch${background === `p:${p.id}` ? " is-on" : ""}`}
          style={{ background: p.css }}
          title={p.name}
          aria-label={p.name}
          aria-pressed={background === `p:${p.id}`}
          disabled={!canManage || pending}
          onClick={() => choose(`p:${p.id}`)}
        />
      ))}
    </div>
  );

  return (
    <>
      <button type="button" className="bar-btn bar-btn-icon" aria-label="Board menu" aria-expanded={open} onClick={() => setOpen(true)}>
        <IconMore size={16} />
      </button>
      {/* Rendered into <body>: the board bar uses backdrop-filter, which would
          otherwise trap this fixed panel inside the bar's 70 px height. */}
      {open && createPortal(
        <>
          <button type="button" className="drawer-scrim" aria-label="Close menu" onClick={() => setOpen(false)} />
          <aside className="drawer" role="dialog" aria-label="Board menu">
            <header className="drawer-head">
              <IconPalette size={18} />
              <h2>Change background</h2>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setOpen(false)}><IconClose size={18} /></button>
            </header>
            <div className="drawer-body">
              {!canManage && <p className="muted-sm">Only managers and admins can change the background.</p>}
              {error && <p className="field-error">{error}</p>}

              <h3 className="drawer-label">Colours</h3>
              <Swatches items={BG_COLORS} />
              <h3 className="drawer-label">Gradients</h3>
              <Swatches items={BG_GRADIENTS} />
              <h3 className="drawer-label">Patterns</h3>
              <Swatches items={BG_PATTERNS} />

              <h3 className="drawer-label">Custom</h3>
              <div className="seg seg-sm" role="tablist">
                <button type="button" className={mode === "color" ? "is-on" : ""} onClick={() => setMode("color")}>One colour</button>
                <button type="button" className={mode === "gradient" ? "is-on" : ""} onClick={() => setMode("gradient")}>Gradient</button>
              </div>
              <div className="custom-bg">
                <div className="custom-preview" style={{ background: boardBg(customToken, code) }} />
                <div className="custom-controls">
                  <label className="color-pick">
                    <input type="color" value={a} onChange={(e) => setA(e.target.value.toLowerCase())} aria-label="First colour" />
                    <span>{a}</span>
                  </label>
                  {mode === "gradient" && (
                    <>
                      <label className="color-pick">
                        <input type="color" value={b} onChange={(e) => setB(e.target.value.toLowerCase())} aria-label="Second colour" />
                        <span>{b}</span>
                      </label>
                      <label className="angle-pick">
                        <span>Angle {deg}°</span>
                        <input type="range" min={0} max={360} step={5} value={deg} onChange={(e) => setDeg(Number(e.target.value))} aria-label="Gradient angle" />
                      </label>
                    </>
                  )}
                </div>
              </div>
              <div className="drawer-actions">
                <button type="button" className="btn btn-dark btn-sm" disabled={!canManage || pending} onClick={() => choose(customToken)}>Use this background</button>
                <button type="button" className="btn-text btn-text-plain" disabled={!canManage || pending} onClick={() => choose(null)}>Reset to default</button>
              </div>
              <p className="hint">Your own photo as a background arrives with file uploads (phase 5).</p>
            </div>
          </aside>
        </>,
        document.body,
      )}
    </>
  );
}
