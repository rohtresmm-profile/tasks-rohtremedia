"use client";

// "Create board" panel from the top bar's Create button (phase 4.5A).
// Layout follows Trello's panel (preview, background, title, visibility,
// template); our own look and our own fields: the board code (starts every
// card number) and the client. Backgrounds are our colours, gradients and
// patterns (no photos). Admins only, like the admin panel.
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { createBoardFromPanel } from "@/app/(app)/b/nav-actions";
import { IconMore, IconPlus, IconLock } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { Popover } from "@/components/ui/core/popover";
import { usePopup } from "@/components/ui/core/steps";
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
  // The boards page's "Create board" buttons open this same panel.
  useEffect(() => {
    const onOpen = () => setOpen(true);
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

  const effectiveCode = codeEdited ? code : suggestCode(title);
  const titleMissing = !title.trim();
  const codeBad = !/^[A-Z][A-Z0-9]{1,5}$/.test(effectiveCode);

  function reset() {
    setBg(FEATURED[0]); setTitle(""); setTouched(false); setCode(""); setCodeEdited(false);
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

  const swatch = (token: string, label: string) => (
    <button key={token} type="button" className="sh-cb-swatch" style={{ background: boardBgThumb(token, "AA") }}
      aria-label={label} aria-pressed={bg === token} title={label} onClick={() => setBg(token)} />
  );
  const nameOf = (token: string) => ALL.find((p) => `p:${p.id}` === token)?.name ?? "Background";
  const grid = (title: string, items: BgPreset[], note?: string) => (
    <div className="ui-field">
      <span>{title}{note && <small> {note}</small>}</span>
      <div className="sh-cb-grid">{items.map((p) => swatch(`p:${p.id}`, p.name))}</div>
    </div>
  );

  return (
    <Popover title="Create board" label="Create board" width={360} open={open} onOpenChange={setOpen}
      trigger={<Button kind="primary" size="md" className="sh-create" aria-label="Create board" icon={<IconPlus size={16} />}>Create</Button>}
      steps={{ bg: { title: "Backgrounds", content: <>{grid("Photos", BG_PHOTOS, "from Unsplash")}{grid("Colours", BG_COLORS)}{grid("Gradients", BG_GRADIENTS)}{grid("Patterns", BG_PATTERNS)}</> } }}
      footer={<>
        {error && <p className="ui-error" role="alert">{error.text}</p>}
        <Button kind="primary" full loading={pending} onClick={create}>Create board</Button>
      </>}>
      <div className="sh-cb-preview" style={{ background: boardBgThumb(bg, "AA") }} aria-hidden="true"><span /><span /><span /></div>

      <div className="ui-field">
        <span>Background <small>{nameOf(bg)}</small></span>
        <div className="sh-cb-row">{FEATURED.map((t) => swatch(t, nameOf(t)))}</div>
        <div className="sh-cb-row" data-small="">{QUICK_COLORS.map((t) => swatch(t, nameOf(t)))}<MoreBackgrounds /></div>
      </div>

      <label className="ui-field">
        <span>Board title <b className="ui-req">*</b></span>
        <input className="ui-input" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} data-autofocus=""
          aria-invalid={touched && titleMissing} aria-describedby="cb-title-msg" placeholder="For example TFV Gaming" />
        {touched && titleMissing && <small id="cb-title-msg" className="ui-error">Board title is required.</small>}
      </label>

      <div className="ui-field">
        <div className="sh-cb-two">
          <label className="ui-field">
            <span>Code</span>
            <input className="ui-input upper" value={effectiveCode} maxLength={6} aria-invalid={touched && codeBad}
              onChange={(e) => { setCodeEdited(true); setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")); }} placeholder="TFV" />
          </label>
          <label className="ui-field">
            <span>Client (optional)</span>
            <input className="ui-input" value={client} maxLength={120} onChange={(e) => setClient(e.target.value)} />
          </label>
        </div>
        <p className="ui-help">{effectiveCode ? <>Cards will be numbered <b>{effectiveCode}-001</b>, {effectiveCode}-002 and so on.</> : "The code starts every card number."}</p>
        {touched && codeBad && <p className="ui-error">Code: 2 to 6 letters or digits, starting with a letter.</p>}
      </div>

      {/* choice cards instead of a dropdown, so nothing spills out of the popup (owner, 2026-12-19) */}
      <div className="ui-field">
        <span>Start with</span>
        <div className="sh-cb-starts" role="radiogroup" aria-label="Start with">
          {[
            { value: "pipeline", label: "Video pipeline", hint: "Ideas, Scripting, Voice-over, Editing, Review, Ready to publish, Published" },
            { value: "empty", label: "Empty board", hint: "No lists; add your own" },
            ...templates.map((t) => ({ value: t.id, label: t.name, hint: "Your template: its lists and labels" })),
          ].map((o) => (
            <button key={o.value} type="button" role="radio" aria-checked={template === o.value} className="sh-cb-start" onClick={() => setTemplate(o.value)}>
              <span className="sh-cb-dot" aria-hidden="true" />
              <span><b>{o.label}</b><small>{o.hint}</small></span>
            </button>
          ))}
        </div>
      </div>
      <p className="ui-help sh-cb-vis"><IconLock size={16} /> Only people you add to the board can see it. Admins always can.</p>
    </Popover>
  );
}

function MoreBackgrounds() {
  const popup = usePopup();
  return <button type="button" className="sh-cb-swatch sh-cb-more" aria-label="More backgrounds" title="More backgrounds" onClick={() => popup.go("bg")}><IconMore size={16} /></button>;
}
