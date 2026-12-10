"use client";

// A/B test on a card, laid out like YouTube's Test & Compare: three rows, each
// a thumbnail with its title (A, B, C). "Generate titles" reads thumbnail A,
// then B, then C, and the script .txt from Attachments, and fills each row's
// title; nothing is saved until Save titles. "Choose" on a row picks the pair
// that ships (the card's cover and chosen title). The test itself runs on
// YouTube (Studio, Test & Compare).
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { applyAiSuggestion, runAiRewrite } from "@/app/(app)/b/ai-actions";
import { saveTitles } from "@/app/(app)/b/actions";
import { choosePair } from "@/app/(app)/b/card-actions";
import { titleProblem, TITLE_MAX } from "@/lib/card-rules";
import type { StoredFile } from "@/lib/file-rules";
import { fmtAgo } from "@/lib/format";
import { IconCheck, IconCopy, IconSpark } from "@/components/icons";
import { ThumbTile } from "./card-files";

type Abc = "a" | "b" | "c";
type Notify = (kind: "ok" | "bad", text: string) => void;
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

export function AbTest({ cardId, editable, thumbs, cover, titles, titleChosen, description, ai, scriptWords, scriptName, notify }: {
  cardId: string; editable: boolean;
  thumbs: Partial<Record<Abc, StoredFile>>; cover: Abc | null;
  titles: Record<Abc, string>; titleChosen: Abc | null; description: string;
  ai: { ready: boolean; latest: AiSuggestion | null };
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
    <div className="ab">
      {editable && (
        <div className={`ab-gen${generating ? " is-running" : ""}`}>
          <span className="ab-gen-icon"><IconSpark size={18} /></span>
          <span className="ab-gen-text">
            <b>Generate titles with AI</b>
            <small>
              {generating
                ? `Reading thumbnail ${ROWS.filter((o) => thumbs[o]).map((o) => o.toUpperCase()).join(", then ")} and the script. Usually 10 to 40 seconds.`
                : !ai.ready
                  ? "Not connected yet: add OPENAI_API_KEY to the server settings (.env.local), then restart."
                  : missing.length
                    ? `Add ${missing.join(" and ")} first.`
                    : `Reads thumbnail ${ROWS.filter((o) => thumbs[o]).map((o) => o.toUpperCase()).join(", then ")} and ${scriptName || "the script"} (${scriptWords.toLocaleString("en-IN")} words), then writes one title for each.`}
            </small>
          </span>
          <button type="button" className="btn btn-dark btn-sm ab-gen-btn" disabled={!ai.ready || missing.length > 0 || generating || saving} onClick={generate}>
            {generating ? "Generating..." : "Generate"} <span aria-hidden="true">&rarr;</span>
          </button>
        </div>
      )}

      <ol className="ab-rows">
        {ROWS.map((o) => {
          const L = o.toUpperCase();
          const isPair = cover === o;
          const len = draft[o].trim().length;
          return (
            <li key={o} className={`ab-row${isPair ? " is-chosen" : ""}`}>
              <div className="ab-thumb">
                <ThumbTile cardId={cardId} option={o} file={thumbs[o]} chosen={isPair} editable={editable} notify={notify}
                  choose={() => choosePair(cardId, o)} chooseText={`Pair ${L} ships: its thumbnail is the cover${draft[o].trim() ? " and its title is chosen" : ""}.`} />
              </div>
              <label className={`ab-title${problems[o] ? " is-bad" : ""}${aiFilled.includes(o) ? " is-ai" : ""}`}>
                <span className="ab-title-label">
                  Title {L}{o === "a" ? " (required)" : ""}
                  {aiFilled.includes(o) && <em><IconSpark size={12} /> AI draft</em>}
                  {titleChosen === o && !dirty && <em className="ab-chosen"><IconCheck size={12} /> Chosen</em>}
                </span>
                {editable ? (
                  <textarea value={draft[o]} rows={3} maxLength={TITLE_MAX + 20} placeholder={`Add title ${L}`}
                    onChange={(e) => setDraft({ ...draft, [o]: e.target.value.replace(/\n/g, " ") })}
                    aria-label={`Title ${L}`} />
                ) : (
                  <span className="ab-title-view">{titles[o] || <em>No title {L}</em>}</span>
                )}
                <span className={`ab-count${len > TITLE_MAX ? " is-bad" : ""}`}>{len}/{TITLE_MAX}</span>
                {problems[o] && <span className="ab-msg">{problems[o]}</span>}
              </label>
            </li>
          );
        })}
      </ol>

      {editable && (
        <div className="ab-foot">
          <span className="ab-foot-msg">
            {need ?? (dirty ? "Unsaved title changes." : thumbCount < 2 ? "Add a second thumbnail and title to test on YouTube (Studio, Test & Compare)." : "Ready for YouTube Test & Compare. Choose the pair that ships.")}
          </span>
          {dirty && <button type="button" className="btn-text btn-text-plain" disabled={saving} onClick={discard}>Discard</button>}
          <button type="button" className="btn btn-dark btn-sm" disabled={!dirty || !valid || saving || generating} onClick={save}>
            {saving ? "Saving..." : "Save titles"}
          </button>
        </div>
      )}

      {ai.latest?.description && <AiDescription cardId={cardId} s={ai.latest} current={description} editable={editable} notify={notify} />}
    </div>
  );
}

/** The description the AI wrote with the last Generate, ready to use or copy. */
function AiDescription({ s, current, editable, notify }: { cardId: string; s: AiSuggestion; current: string; editable: boolean; notify: Notify }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const same = s.description.trim() === current.trim();
  const use = () => start(async () => {
    const r = await applyAiSuggestion(s.id, { description: true });
    if (!r.ok) notify("bad", r.error); else { notify("ok", "Description updated."); router.refresh(); }
  });
  const copy = async () => { try { await navigator.clipboard.writeText(s.description); notify("ok", "Description copied."); } catch { notify("bad", "Could not copy."); } };
  return (
    <details className="ab-desc">
      <summary>
        <IconSpark size={14} /> AI description with hashtags
        <small>{s.by} · {fmtAgo(s.at)}</small>
      </summary>
      <div className="ab-desc-body">{s.description}</div>
      <div className="ab-desc-tools">
        {editable && (same
          ? <span className="ai-used"><IconCheck size={13} /> In use</span>
          : <button type="button" className="btn btn-light btn-sm" disabled={busy} onClick={use}>Use as description</button>)}
        <button type="button" className="btn btn-light btn-sm" onClick={copy}><IconCopy size={14} /> Copy</button>
        <span className="ai-meta">{s.model}. Check facts before publishing.</span>
      </div>
    </details>
  );
}
