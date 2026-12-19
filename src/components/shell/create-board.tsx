"use client";

// "Create board" panel from the top bar's Create button (phase 4.5A).
// Layout follows Trello's panel (preview, background, title, visibility,
// template); our own look and our own fields: the board code (starts every
// card number) and the client. Backgrounds are our colours, gradients and
// patterns (no photos). Admins only, like the admin panel.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createBoardFromPanel } from "@/app/(app)/b/nav-actions";
import { IconBack, IconClose, IconMore, IconPlus, IconLock } from "@/components/icons";
import { OPEN_CREATE_BOARD } from "./events";
import { BG_COLORS, BG_GRADIENTS, BG_PATTERNS, BG_PHOTOS, boardBgThumb, type BgPreset } from "@/lib/board-bg";

const FEATURED = ["p:ph-alpine", "p:ph-milkyway", "p:ph-peaks", "p:glow"];
const QUICK_COLORS = ["p:crimson", "p:royal", "p:forest", "p:plum", "p:graphite"];
const ALL = [...BG_PHOTOS, ...BG_COLORS, ...BG_GRADIENTS, ...BG_PATTERNS];

/** "TFV Gaming" -> "TFV"; "Daily Shorts Channel" -> "DSC". 2 to 6 letters or digits, starting with a letter. */
function suggestCode(title: string): string {
  const words = title.toUpperCase().replace(/[^A-Z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  if (!words.length) return "";
  const first = words[0];
  if (/^[A-Z][A-Z0-9]{1,5}$/.test(first) && first.length <= 4) return first;
  let code = words.map((w) => w[0]).join("").replace(/^[0-9]+/, "").slice(0, 4);
  if (code.length < 3) code = (code + first.slice(1)).replace(/^[0-9]+/, "").slice(0, 3);
  return /^[A-Z][A-Z0-9]{1,5}$/.test(code) ? code : "";
}

export function CreateBoard({ templates = [] }: { templates?: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"main" | "bg">("main");
  // The boards page's "Create board" buttons open this same panel.
  useEffect(() => {
    const onOpen = () => { setOpen(true); setView("main"); };
    window.addEventListener(OPEN_CREATE_BOARD, onOpen);
    return () => window.removeEventListener(OPEN_CREATE_BOARD, onOpen);
  }, []);
  const [bg, setBg] = useState<string>(FEATURED[0]);
  const [title, setTitle] = useState("");
  const [touched, setTouched] = useState(false);
  const [code, setCode] = useState("");
  const [codeEdited, setCodeEdited] = useState(false);
  const [client, setClient] = useState("");
  const [template, setTemplate] = useState<string>("pipeline");
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);

  const effectiveCode = codeEdited ? code : suggestCode(title);
  const titleMissing = !title.trim();
  const codeBad = !/^[A-Z][A-Z0-9]{1,5}$/.test(effectiveCode);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => titleInput.current?.focus(), 0);
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (box.current?.contains(t) || (t instanceof Element && t.closest(".rt-options"))) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".rt-options")) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function reset() {
    setView("main"); setBg(FEATURED[0]); setTitle(""); setTouched(false); setCode(""); setCodeEdited(false);
    setClient(""); setTemplate("pipeline"); setError(null);
  }

  function create() {
    setTouched(true);
    if (titleMissing || codeBad) return;
    setError(null);
    start(async () => {
      const r = await createBoardFromPanel({ name: title, code: effectiveCode, client, background: bg, template });
      if (!r.ok) {
        setError({ text: r.error, field: r.field });
        return;
      }
      setOpen(false);
      reset();
      router.push(`/b/${r.code}`);
    });
  }

  const Swatch = ({ token, label }: { token: string; label: string }) => (
    <button type="button" className={`cb-swatch${bg === token ? " is-on" : ""}`} style={{ background: boardBgThumb(token, "AA") }}
      aria-label={label} aria-pressed={bg === token} title={label} onClick={() => setBg(token)} />
  );
  const nameOf = (token: string) => ALL.find((p) => `p:${p.id}` === token)?.name ?? "Background";
  const Grid = ({ items }: { items: BgPreset[] }) => (
    <div className="cb-grid">{items.map((p) => <Swatch key={p.id} token={`p:${p.id}`} label={p.name} />)}</div>
  );

  return (
    <div className="cb" ref={box}>
      <button type="button" className="btn btn-primary btn-sm topbar-create" aria-expanded={open} onClick={() => { setOpen((v) => !v); setView("main"); }}>
        <IconPlus size={15} /> Create
      </button>
      {open && (
        <div className="cb-pop" role="dialog" aria-label="Create board">
          <header className="cb-head">
            {view === "bg"
              ? <button type="button" className="icon-btn" aria-label="Back" onClick={() => setView("main")}><IconBack size={18} /></button>
              : <span className="cb-head-space" />}
            <h2>{view === "bg" ? "Backgrounds" : "Create board"}</h2>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => setOpen(false)}><IconClose size={18} /></button>
          </header>

          {view === "bg" ? (
            <div className="cb-body">
              <p className="cb-label">Photos <small>from Unsplash</small></p>
              <Grid items={BG_PHOTOS} />
              <p className="cb-label">Colours</p>
              <Grid items={BG_COLORS} />
              <p className="cb-label">Gradients</p>
              <Grid items={BG_GRADIENTS} />
              <p className="cb-label">Patterns</p>
              <Grid items={BG_PATTERNS} />
            </div>
          ) : (
            <div className="cb-body">
              <div className="cb-preview" style={{ background: boardBgThumb(bg, "AA") }} aria-hidden="true">
                <span /><span /><span />
              </div>

              <p className="cb-label">Background <small>{nameOf(bg)}</small></p>
              <div className="cb-row">{FEATURED.map((t) => <Swatch key={t} token={t} label={nameOf(t)} />)}</div>
              <div className="cb-row cb-row-small">
                {QUICK_COLORS.map((t) => <Swatch key={t} token={t} label={nameOf(t)} />)}
                <button type="button" className="cb-more" aria-label="More backgrounds" onClick={() => setView("bg")}><IconMore size={16} /></button>
              </div>

              <label className="field cb-field">
                <span>Board title <b className="req">*</b></span>
                <input ref={titleInput} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)}
                  aria-invalid={touched && titleMissing} aria-describedby="cb-title-msg" placeholder="For example TFV Gaming" />
              </label>
              {touched && titleMissing && <p id="cb-title-msg" className="field-msg">Board title is required.</p>}

              <div className="form-grid cb-grid2">
                <label className="field cb-field">
                  <span>Code</span>
                  <input value={effectiveCode} maxLength={6} className="upper" aria-invalid={touched && codeBad}
                    onChange={(e) => { setCodeEdited(true); setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")); }}
                    placeholder="TFV" />
                </label>
                <label className="field cb-field">
                  <span>Client (optional)</span>
                  <input value={client} maxLength={120} onChange={(e) => setClient(e.target.value)} />
                </label>
              </div>
              <p className="cb-note">{effectiveCode ? <>Cards will be numbered <b>{effectiveCode}-001</b>, {effectiveCode}-002 and so on.</> : "The code starts every card number."}</p>
              {touched && codeBad && <p className="field-msg">Code: 2 to 6 letters or digits, starting with a letter.</p>}

              {/* choice cards instead of a dropdown, so nothing spills out of the popup (owner, 2026-12-19) */}
              <div className="cb-field">
                <span className="cb-label">Start with</span>
                <div className="cb-starts" role="radiogroup" aria-label="Start with">
                  {[
                    { value: "pipeline", label: "Video pipeline", hint: "Ideas, Scripting, Voice-over, Editing, Review, Ready to publish, Published" },
                    { value: "empty", label: "Empty board", hint: "No lists; add your own" },
                    ...templates.map((t) => ({ value: t.id, label: t.name, hint: "Your template: its lists and labels" })),
                  ].map((o) => (
                    <button key={o.value} type="button" role="radio" aria-checked={template === o.value}
                      className={`cb-start${template === o.value ? " is-on" : ""}`} onClick={() => setTemplate(o.value)}>
                      <span className="cb-start-dot" aria-hidden="true" />
                      <span className="cb-start-text"><b>{o.label}</b><small>{o.hint}</small></span>
                    </button>
                  ))}
                </div>
              </div>
              <p className="cb-vis"><IconLock size={14} /> Only people you add to the board can see it. Admins always can.</p>

            </div>
          )}
          {view === "main" && (
            <footer className="cb-foot">
              {error && <p className="field-error cb-error" role="alert">{error.text}</p>}
              <button type="button" className="btn btn-primary btn-block" disabled={pending} onClick={create}>
                {pending ? "Creating…" : "Create board"}
              </button>
            </footer>
          )}
        </div>
      )}
    </div>
  );
}
