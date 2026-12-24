"use client";

// Card motions on the board (2026-12-24).
//   04 Expanding cards  the card window grows out of the card you clicked, so
//                       you never lose your place (clip + slide, no stretched text).
//   13 Animated undo    an archived card folds out of its list; Undo brings it
//                       back into the same spot, unfolding.
// All Web Animations; every one starts from where the element is right now.

const reduce = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";

// ---------------------------------------------------------------- 04 expanding cards
let origin: { n: number; rect: DOMRect; at: number } | null = null;
let grownAt = 0;

/** Remember where the clicked card is on screen. */
export function setCardOrigin(n: number, rect: DOMRect) {
  origin = { n, rect, at: Date.now() };
}

/** The card window grows from the clicked card; true when it did. */
export function growFromCard(el: HTMLElement, n?: number): boolean {
  const o = origin;
  if (!o || Date.now() - o.at > 2500 || (n !== undefined && o.n !== n) || reduce()) return false;
  origin = null;
  grownAt = Date.now();
  const m = el.getBoundingClientRect();
  const dx = o.rect.left - m.left;
  const dy = o.rect.top - m.top;
  const right = Math.max(0, m.width - o.rect.width);
  const bottom = Math.max(0, m.height - o.rect.height);
  el.style.animation = "none";
  el.animate([
    { transform: `translate(${dx}px, ${dy}px)`, clipPath: `inset(0px ${right}px ${bottom}px 0px round 12px)`, opacity: 0.9 },
    { transform: "translate(0, 0)", clipPath: "inset(0px 0px 0px 0px round 12px)", opacity: 1 },
  ], { duration: 340, easing: EASE });
  return true;
}

/** True right after a card window grew (the loaded card replacing the outline should not animate again). */
export const justGrew = () => Date.now() - grownAt < 1500;

// ---------------------------------------------------------------- 13 animated undo
/** Folds a card out of its list (height, fade, a small shrink), then calls done. */
export function foldOut(el: HTMLElement | null, done: () => void) {
  if (!el || reduce()) { done(); return; }
  const h = el.getBoundingClientRect().height;
  el.style.overflow = "hidden";
  const a = el.animate([
    { height: `${h}px`, opacity: 1, transform: "scale(1)" },
    { height: `${h}px`, opacity: 0, transform: "scale(0.94)", offset: 0.55 },
    { height: "0px", opacity: 0, transform: "scale(0.94)", marginBottom: "-8px" },
  ], { duration: 300, easing: EASE, fill: "forwards" });
  a.onfinish = done;
  a.oncancel = done;
}

/** Unfolds a card that came back (Undo) in its old spot. */
export function foldIn(el: HTMLElement | null) {
  if (!el || reduce()) return;
  const h = el.getBoundingClientRect().height;
  el.animate([
    { height: "0px", opacity: 0, transform: "scale(0.94)", overflow: "hidden" },
    { height: `${h}px`, opacity: 0, transform: "scale(0.94)", overflow: "hidden", offset: 0.45 },
    { height: `${h}px`, opacity: 1, transform: "scale(1)", overflow: "hidden" },
  ], { duration: 360, easing: EASE });
}
