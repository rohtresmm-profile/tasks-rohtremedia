"use client";

// A/B test on a card, laid out like YouTube's Test & Compare: three rows, each
// a thumbnail with its title (A, B, C). "Generate titles" reads thumbnail A,
// then B, then C, and the script .txt from Attachments, and fills each row's
// title; nothing is saved until Save titles. "Choose" on a row picks the pair
// that ships (the card's cover and chosen title). The test itself runs on
// YouTube (Studio, Test & Compare).
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { saveTitles } from "@/app/(app)/b/actions";
import { applyAiSuggestion, runAiRewrite } from "@/app/(app)/b/ai-actions";
import { choosePair } from "@/app/(app)/b/card-actions";
import { IconCheck, IconChevron, IconCopy, IconImage, IconSpark } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { Dialog } from "@/components/ui/core/dialog";
import { titleProblem, TITLE_MAX } from "@/lib/card-rules";
import type { StoredFile } from "@/lib/file-rules";
import { fmtAgo } from "@/lib/format";
import { ThumbTile } from "./card-files";
import { AiButton, type Notify } from "./card-parts";

type Abc = "a" | "b" | "c";
export type AiSuggestion = {
  id: string;
  titles: Partial<Record<Abc, string>>;
  description: string;
  hashtags: string[];
  model: string;
  at: string;
  by: string;
};
const ROWS = ["a", "b", "c"] as const;

/** The dialog over the card. What you typed lives here, so unsaved titles and a
 *  running Generate survive closing and opening it again. */
export function AbTestDialog({ open, onClose, cardId, editable, thumbs, cover, titles, titleChosen, description, ai, scriptWords, scriptName, notify }: {
  open: boolean; onClose: () => void;
  cardId: string; editable: boolean;
  thumbs: Partial<Record<Abc, StoredFile>>; cover: Abc | null;
  titles: Record<Abc, string>; titleChosen: Abc | null; description: string;
  ai: { ready: boolean; allowed: boolean; latest: AiSuggestion | null };
  scriptWords: number; scriptName: string; notify: Notify;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Record<Abc, string>>(titles);
  const [generating, startGen] = useTransition();
  const [saving, startSave] = useTransition();
  const [aiFilled, setAiFilled] = useState<Abc[]>([]);
  const dirty = ROWS.some((o) => draft[o] !== titles[o]);

  // Saved titles changed (another person, or after Save): show them unless this person is mid-edit.
  useEffect(() => { if (!dirty) setDraft(titles); }, [titles.a, titles.b, titles.c]); // eslint-disable-line react-hooks/exhaustive-deps

  const thumbCount = ROWS.filter((o) => thumbs[o]).length;
  const missing = [!thumbCount && "at least one thumbnail", !scriptWords && "the script .txt file in Attachments"].filter(Boolean) as string[];
  const problems = Object.fromEntries(ROWS.map((o) => [o, titleProblem(draft[o])])) as Record<Abc, string | null>;
  const need = !draft.a.trim() ? "Title A is required." : null;
  const valid = !need && ROWS.every((o) => !problems[o]);
  const reads = ROWS.filter((o) => thumbs[o]).map((o) => o.toUpperCase()).join(", then ");

  const generate = () => startGen(async () => {
    const r = await runAiRewrite(cardId);
    if (!r.ok) { notify("bad", r.error); return; }
    const filled = ROWS.filter((o) => r.titles[o]);
    setDraft((d) => ({ ...d, ...Object.fromEntries(filled.map((o) => [o, r.titles[o]!])) }));
    setAiFilled(filled);
    notify("ok", `Titles written for ${filled.map((o) => o.toUpperCase()).join(", ")}. Check them, then press Save titles.`);
    router.refresh();
  });

  const save = () => startSave(async () => {
    const prefer = [titleChosen, cover, "a", "b", "c"] as (Abc | null)[];
    const chosen = prefer.find((o): o is Abc => Boolean(o && draft[o].trim()))!;
    const r = await saveTitles(cardId, draft.a, draft.b, draft.c, chosen);
    if (!r.ok) { notify("bad", r.error); return; }
    setAiFilled([]);
    notify("ok", "Titles saved.");
    router.refresh();
  });
  const discard = () => { setDraft(titles); setAiFilled([]); };

  return (
    <Dialog open={open} onClose={onClose} size="lg" className="cd-ab-box" title="A/B test"
      description="Test and compare your thumbnails and titles. Prepare up to 3 pairs here, then set the test in YouTube Studio (Test & Compare)."
      footer={editable && (
        <>
          <span className="cd-ab-state">
            {need ?? (dirty ? "Unsaved title changes." : thumbCount < 2 ? "Add a second thumbnail and title to test on YouTube (Studio, Test & Compare)." : "Ready for YouTube Test & Compare. Choose the pair that ships.")}
          </span>
          {dirty && <Button disabled={saving} onClick={discard}>Discard</Button>}
          <Button kind="primary" loading={saving} disabled={!dirty || !valid || generating} onClick={save}>Save titles</Button>
        </>
      )}>
      {/* the keyboard starts here, not in a title box */}
      <div className="cd-ab" tabIndex={-1} data-autofocus="">
        {editable && (
          <div className="cd-ab-ai" data-running={generating || undefined}>
            <span className="cd-ab-ai-icon" aria-hidden="true"><IconSpark size={18} /></span>
            <p>
              <b>Generate titles with AI</b>
              {generating
                ? `Reading thumbnail ${reads} and the script. Usually 10 to 40 seconds.`
                : !ai.allowed ? "AI is not switched on for you. Ask an admin to turn it on in Admin > People."
                : !ai.ready ? "Not connected yet: add OPENAI_API_KEY to the server settings (.env.local), then restart."
                : missing.length ? `Add ${missing.join(" and ")} first.`
                : `Reads thumbnail ${reads} and ${scriptName || "the script"} (${scriptWords.toLocaleString("en-IN")} words), then writes one title for each.`}
            </p>
            <AiButton size="lg" busy={generating} disabled={!ai.allowed || !ai.ready || missing.length > 0 || generating || saving} onClick={generate}>{generating ? "Generating…" : "Generate"}</AiButton>
          </div>
        )}

        <ol className="cd-ab-rows">
          {ROWS.map((o) => {
            const L = o.toUpperCase();
            const len = draft[o].trim().length;
            return (
              <li key={o} data-chosen={cover === o || undefined}>
                <ThumbTile cardId={cardId} option={o} file={thumbs[o]} chosen={cover === o} editable={editable} notify={notify}
                  choose={() => choosePair(cardId, o)} chooseText={`Pair ${L} ships: its thumbnail is the cover${draft[o].trim() ? " and its title is chosen" : ""}.`} />
                <label className="ui-field">
                  <span className="cd-ab-label">
                    Title {L}{o === "a" ? " (required)" : ""}
                    {aiFilled.includes(o) && <em className="cd-tag" data-tone="soon"><IconSpark size={12} /> AI draft</em>}
                    {titleChosen === o && !dirty && <em className="cd-tag" data-tone="ok"><IconCheck size={12} /> Chosen</em>}
                    <small data-bad={len > TITLE_MAX || undefined}>{len}/{TITLE_MAX}</small>
                  </span>
                  {editable ? (
                    <textarea className="ui-input" value={draft[o]} rows={2} maxLength={TITLE_MAX + 20} placeholder={`Add title ${L}`} aria-label={`Title ${L}`} aria-invalid={Boolean(problems[o]) || undefined}
                      onChange={(e) => setDraft({ ...draft, [o]: e.target.value.replace(/\n/g, " ") })} />
                  ) : (
                    <span className="cd-ab-title">{titles[o] || <em>No title {L}</em>}</span>
                  )}
                  {problems[o] && <span className="ui-error">{problems[o]}</span>}
                </label>
              </li>
            );
          })}
        </ol>

        {ai.latest?.description && <AiDescription s={ai.latest} current={description} editable={editable} notify={notify} />}
      </div>
    </Dialog>
  );
}

/** The description the AI wrote with the last Generate, ready to use or copy. */
function AiDescription({ s, current, editable, notify }: { s: AiSuggestion; current: string; editable: boolean; notify: Notify }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const same = s.description.trim() === current.trim();
  const use = () => start(async () => {
    const r = await applyAiSuggestion(s.id, { description: true });
    if (!r.ok) notify("bad", r.error); else { notify("ok", "Description updated."); router.refresh(); }
  });
  const copy = async () => { try { await navigator.clipboard.writeText(s.description); notify("ok", "Description copied."); } catch { notify("bad", "Could not copy."); } };
  return (
    <details className="cd-ab-desc">
      <summary>
        <IconSpark size={16} /> AI description with hashtags
        <small>{s.by} · {fmtAgo(s.at)}</small>
        <IconChevron size={16} className="cd-caret" />
      </summary>
      <div className="cd-ab-desc-text">{s.description}</div>
      <div className="cd-ab-desc-foot">
        {editable && (same
          ? <span className="cd-tag" data-tone="ok"><IconCheck size={12} /> In use</span>
          : <Button size="sm" loading={busy} onClick={use}>Use as description</Button>)}
        <Button size="sm" icon={<IconCopy size={16} />} onClick={copy}>Copy</Button>
        <small>{s.model}. Check facts before publishing.</small>
      </div>
    </details>
  );
}

/** On the card: the pairs at a glance; a click opens the A/B test. */
export function AbSummary({ thumbs, titles, cover, titleChosen, onOpen }: {
  thumbs: Partial<Record<Abc, StoredFile>>; titles: Record<Abc, string>; cover: Abc | null; titleChosen: Abc | null; onOpen: () => void;
}) {
  const rows = ROWS.filter((o) => thumbs[o] || titles[o].trim());
  if (!rows.length) return <p className="ui-help">No thumbnails or titles yet. Open the A/B test to add up to 3 pairs.</p>;
  return (
    <ul className="cd-rows">
      {rows.map((o) => {
        const f = thumbs[o];
        return (
          <li key={o}>
            <button type="button" className="cd-pair" onClick={onOpen} aria-label={`Open A/B test, pair ${o.toUpperCase()}`}>
              <span className="cd-thumb">
                {f
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={f.view} alt="" loading="lazy" />
                  : <IconImage size={18} />}
                <span className="cd-letter">{o.toUpperCase()}</span>
              </span>
              <span className="cd-pair-text">
                {titles[o] ? <b>{titles[o]}</b> : <em>No title {o.toUpperCase()}</em>}
                {(cover === o || titleChosen === o) && <span className="cd-tag" data-tone="ok"><IconCheck size={12} /> Ships</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
