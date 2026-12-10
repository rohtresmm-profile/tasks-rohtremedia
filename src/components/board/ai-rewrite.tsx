"use client";

// Phase 8: the AI rewrite section on a card. One button sends thumbnails A, B, C
// and the current script to OpenAI; the suggestion (one title per thumbnail and
// a description with hashtags) is shown here and kept on the card. Nothing on
// the card changes until someone presses Use.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { applyAiSuggestion, runAiRewrite } from "@/app/(app)/b/ai-actions";
import { byteLength, DESCRIPTION_MAX, TITLE_MAX } from "@/lib/card-rules";
import type { StoredFile } from "@/lib/file-rules";
import { fmtAgo } from "@/lib/format";
import { IconCheck, IconCopy, IconImage, IconSpark } from "@/components/icons";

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

export function AiRewrite({ cardId, editable, ready, thumbs, scriptWords, scriptName, current, suggestion, notify }: {
  cardId: string; editable: boolean; ready: boolean;
  thumbs: Partial<Record<Abc, StoredFile>>; scriptWords: number; scriptName: string;
  current: { a: string; b: string; c: string; description: string };
  suggestion: AiSuggestion | null; notify: Notify;
}) {
  const router = useRouter();
  const [running, startRun] = useTransition();
  const [applying, startApply] = useTransition();
  const thumbCount = Object.keys(thumbs).length;
  const missing = [
    !thumbCount && "at least one thumbnail",
    !scriptWords && "the script .txt file (Attachments)",
  ].filter(Boolean) as string[];
  const canRun = editable && ready && !missing.length && !running;

  const run = () => startRun(async () => {
    const r = await runAiRewrite(cardId);
    if (!r.ok) notify("bad", r.error);
    else { notify("ok", "New suggestion ready. Nothing on the card changed yet: press Use on what you want."); router.refresh(); }
  });
  const use = (what: { titles?: Abc[]; description?: boolean }, okText: string) => {
    if (!suggestion) return;
    startApply(async () => {
      const r = await applyAiSuggestion(suggestion.id, what);
      if (!r.ok) notify("bad", r.error);
      else { notify("ok", okText); router.refresh(); }
    });
  };
  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); notify("ok", `${what} copied.`); } catch { notify("bad", "Could not copy."); }
  };

  const options = (["a", "b", "c"] as const).filter((o) => suggestion?.titles[o]);
  const desc = suggestion?.description ?? "";
  const descBytes = byteLength(desc);
  const sameDesc = desc.trim() === current.description.trim();

  return (
    <div className={`ai-box${running ? " is-running" : ""}`}>
      {!suggestion && !running && (
        <p className="ai-intro">
          OpenAI looks at thumbnails A, B and C and reads the script file in Attachments (the newest version), then writes one title for each thumbnail and a description with hashtags.
          Nothing on the card changes until you press <b>Use</b>.
        </p>
      )}

      <div className="ai-run">
        <span className="ai-ready">
          <span className={thumbCount ? "is-ok" : ""}><IconImage size={14} /> {thumbCount} of 3 thumbnails</span>
          <span className={scriptWords ? "is-ok" : ""}>{scriptWords ? <IconCheck size={14} /> : null} {scriptWords ? `${scriptName || "Script"}, ${scriptWords.toLocaleString("en-IN")} words` : "No script .txt yet"}</span>
        </span>
        {editable && (
          <button type="button" className="btn btn-dark btn-sm ai-go" disabled={!canRun} onClick={run}
            title={!ready ? "Add OPENAI_API_KEY to the server settings first" : missing.length ? `Add ${missing.join(" and ")} first` : undefined}>
            <IconSpark size={15} /> {running ? "Writing..." : suggestion ? "Write again" : "Write titles and description"}
          </button>
        )}
      </div>
      {editable && !ready && <p className="ai-note">AI rewrite is not connected yet. Add OPENAI_API_KEY to the server settings (.env.local), then restart the app.</p>}
      {editable && ready && missing.length > 0 && <p className="ai-note">Add {missing.join(" and ")} to the card first.</p>}
      {running && <p className="ai-wait" aria-live="polite">Reading {thumbCount} thumbnail{thumbCount === 1 ? "" : "s"} and the script. This usually takes 10 to 40 seconds.</p>}

      {suggestion && (
        <div className="ai-result" aria-busy={running}>
          <p className="ai-sec">Titles</p>
          <ul className="ai-titles">
            {options.map((o) => {
              const t = suggestion.titles[o]!;
              const cur = o === "a" ? current.a : o === "b" ? current.b : current.c;
              const same = t.trim() === cur.trim();
              const file = thumbs[o];
              return (
                <li key={o} className="ai-title">
                  <span className="ai-thumb">
                    {file
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={file.view} alt={`Thumbnail ${o.toUpperCase()}`} loading="lazy" />
                      : <IconImage size={16} />}
                    <i>{o.toUpperCase()}</i>
                  </span>
                  <span className="ai-title-text">
                    <b>{t}</b>
                    <small className={t.length > TITLE_MAX ? "is-bad" : ""}>{t.length}/{TITLE_MAX} characters</small>
                  </span>
                  {editable && (
                    same
                      ? <span className="ai-used"><IconCheck size={13} /> In use</span>
                      : <button type="button" className="btn btn-light btn-sm" disabled={applying} onClick={() => use({ titles: [o] }, `Title ${o.toUpperCase()} updated.`)}>Use as {o.toUpperCase()}</button>
                  )}
                  <button type="button" className="icon-btn" title="Copy title" aria-label={`Copy title ${o.toUpperCase()}`} onClick={() => copy(t, `Title ${o.toUpperCase()}`)}><IconCopy size={15} /></button>
                </li>
              );
            })}
          </ul>

          {desc && (
            <>
              <div className="ai-sec-row">
                <p className="ai-sec">Description</p>
                <span className={`ai-count${descBytes > DESCRIPTION_MAX ? " is-bad" : ""}`}>{desc.length.toLocaleString("en-IN")} characters</span>
              </div>
              <div className="ai-desc">{desc}</div>
              {suggestion.hashtags.length > 0 && (
                <p className="ai-tags">{suggestion.hashtags.map((h) => <span key={h}>{h}</span>)}</p>
              )}
              <div className="ai-desc-tools">
                {editable && (sameDesc
                  ? <span className="ai-used"><IconCheck size={13} /> In use</span>
                  : <button type="button" className="btn btn-light btn-sm" disabled={applying} onClick={() => use({ description: true }, "Description updated.")}>Use description</button>)}
                <button type="button" className="btn btn-light btn-sm" onClick={() => copy(desc, "Description")}><IconCopy size={14} /> Copy</button>
              </div>
            </>
          )}

          <div className="ai-foot">
            {editable && (
              <button type="button" className="btn btn-dark btn-sm" disabled={applying || running}
                onClick={() => use({ titles: options, description: Boolean(desc) }, "Titles and description updated.")}>
                Use all
              </button>
            )}
            <span className="ai-meta">Suggested by {suggestion.by} · {fmtAgo(suggestion.at)} · {suggestion.model}. Check facts before publishing.</span>
          </div>
        </div>
      )}
    </div>
  );
}
