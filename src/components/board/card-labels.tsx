"use client";

// Phase 4.7A: labels as people see them.
//  - LabelChip: one coloured label (title or colour only).
//  - CardLabels: the labels on a card front. Clicking any label folds all
//    labels on the board into slim bars (or opens them again), like Trello;
//    the choice is kept per browser. With many labels the first 4 show and a
//    "+N" chip opens the rest for that card.
//  - LabelPrefs: applies the person's colourblind setting and the slim
//    choice as classes on <html>, so every label on the page follows them.
import { useEffect, useState } from "react";
import { colorName, hueOf, type LabelColor } from "@/lib/labels";

const SLIM_KEY = "rt-labels-slim";
const FIRST = 4;

export function LabelChip({ name, color, className = "" }: { name: string; color: LabelColor; className?: string }) {
  return (
    <span className={`lbl lc-${color} lh-${hueOf(color)}${name ? "" : " lbl-empty"} ${className}`} title={name ? `${name} (${colorName(color)})` : colorName(color)}>
      {name}
    </span>
  );
}

export function CardLabels({ labels }: { labels: { text: string; color: LabelColor }[] }) {
  const [all, setAll] = useState(false);
  if (!labels.length) return null;
  const shown = all ? labels : labels.slice(0, FIRST);
  const toggleSlim = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const on = !document.documentElement.classList.contains("labels-slim");
    document.documentElement.classList.toggle("labels-slim", on);
    try { localStorage.setItem(SLIM_KEY, on ? "1" : "0"); } catch { /* private mode */ }
  };
  return (
    <div className="card-labels">
      {shown.map((l, i) => (
        <span
          key={`${l.color}-${l.text}-${i}`}
          role="button"
          tabIndex={0}
          className="card-label-hit"
          aria-label={`${l.text || colorName(l.color)} label. Show or hide label titles`}
          onClick={toggleSlim}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") toggleSlim(e); }}
        >
          <LabelChip name={l.text} color={l.color} />
        </span>
      ))}
      {!all && labels.length > FIRST && (
        <span
          role="button"
          tabIndex={0}
          className="lbl lbl-more"
          aria-label={`Show ${labels.length - FIRST} more labels`}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setAll(true); }}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); setAll(true); } }}
        >
          +{labels.length - FIRST}
        </span>
      )}
    </div>
  );
}

export function LabelPrefs({ patterns }: { patterns: boolean }) {
  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle("cb-labels", patterns);
    try { html.classList.toggle("labels-slim", localStorage.getItem(SLIM_KEY) === "1"); } catch { /* private mode */ }
  }, [patterns]);
  return null;
}

/** Colourblind mode on this page right now (set by LabelPrefs or the Labels popup). */
export const patternsOn = () => typeof document !== "undefined" && document.documentElement.classList.contains("cb-labels");
