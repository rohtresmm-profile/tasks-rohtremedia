"use client";

// Small motions that make Rohtrello feel responsive (2026-12-24). One
// listener set for the whole app (mounted once in the root layout):
//   01 Button press   every button shrinks a little while pressed and springs
//                     back on release (Web Animations on `scale`, so it never
//                     fights a button's own CSS transitions).
//   05 Magnetic       the main red buttons (Create, primary form buttons) lean
//                     slightly toward the mouse and spring back when it leaves.
//   06 Spotlight      board tiles, cards, template and dashboard tiles light up
//                     softly under the mouse (CSS reads --mx / --my).
//   Blur-up           images still loading start blurred and sharpen in.
// All of it is interruptible: a new press or move starts from wherever the
// element is right now. Mouse and pen only for 05 and 06; nothing moves with
// "reduce motion" on.
import { useEffect } from "react";

const PRESS = ".btn, .bar-btn, .icon-btn, .ig-eye, .qe-btn, .pn-btn, .pu-more, .rp-day, .card-toolbar > button, .topbar-create, .bv-switch, .dh-add";
const MAGNET = ".topbar-create, .btn-primary:not(.btn-sm), [data-magnetic]";
const SPOT = ".bh-tile, .board-page .card, .tg-card, .bv-tile, .stat";
const SPRING = "cubic-bezier(0.34, 1.56, 0.64, 1)";
// Blur-up: covers, thumbnails and file previews start blurred and sharpen as they arrive
// (their frames already hold the space, so nothing jumps).
const BLUR = ".card-cover img, .modal-cover-img img, .th-frame img, .fs-shot img, .att-thumb img, .abs-thumb img, .tg-card img, .ab-dialog img";

function currentScale(el: HTMLElement): number {
  const s = getComputedStyle(el).scale;
  const n = s && s !== "none" ? Number.parseFloat(s) : 1;
  return Number.isFinite(n) ? n : 1;
}

export function Motion() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");

    // ---- 01 press
    let pressed: HTMLElement | null = null;
    const press = (el: HTMLElement, to: number, release: boolean) => {
      const from = currentScale(el);
      el.getAnimations().forEach((a) => { if (a.id === "rt-press") a.cancel(); });
      const frames = release ? [{ scale: from }, { scale: 1.015, offset: 0.55 }, { scale: 1 }] : [{ scale: from }, { scale: to }];
      el.animate(frames, { id: "rt-press", duration: release ? 320 : 110, easing: release ? "ease-out" : "cubic-bezier(0.2, 0, 0, 1)", fill: release ? "none" : "forwards" });
    };
    const onDown = (e: PointerEvent) => {
      if (reduce.matches || e.button !== 0) return;
      const el = (e.target as Element | null)?.closest?.<HTMLElement>(PRESS);
      if (!el || (el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true") return;
      pressed = el;
      press(el, 0.96, false);
    };
    const onUp = () => {
      if (!pressed) return;
      const el = pressed;
      pressed = null;
      press(el, 1, true);
    };

    // ---- 05 magnetic + 06 spotlight
    let magnet: HTMLElement | null = null;
    const pull = (el: HTMLElement, to: string, spring: boolean) => {
      const now = getComputedStyle(el).translate;
      el.getAnimations().forEach((a) => { if (a.id === "rt-magnet") a.cancel(); });
      el.animate([{ translate: now === "none" ? "0px 0px" : now }, { translate: to }],
        { id: "rt-magnet", duration: spring ? 420 : 160, easing: spring ? SPRING : "ease-out", fill: "forwards" });
    };
    const letGo = (el: HTMLElement) => pull(el, "0px 0px", true);
    const onMove = (e: PointerEvent) => {
      if (!finePointer.matches || e.pointerType === "touch") return;
      const target = e.target as Element | null;
      const spot = target?.closest?.<HTMLElement>(SPOT);
      if (spot) {
        const r = spot.getBoundingClientRect();
        spot.style.setProperty("--mx", `${e.clientX - r.left}px`);
        spot.style.setProperty("--my", `${e.clientY - r.top}px`);
      }
      if (reduce.matches) return;
      const m = target?.closest?.<HTMLElement>(MAGNET) ?? null;
      if (magnet && magnet !== m) letGo(magnet);
      magnet = m && !(m as HTMLButtonElement).disabled ? m : null;
      if (!magnet) return;
      const r = magnet.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      pull(magnet, `${(dx * 4).toFixed(2)}px ${(dy * 3).toFixed(2)}px`, false);
    };
    const onLeaveDoc = () => { if (magnet) { letGo(magnet); magnet = null; } };

    // ---- blur-up images
    const mark = (img: HTMLImageElement) => {
      if (img.dataset.blur) return;
      img.dataset.blur = "1";
      if (img.complete && img.naturalWidth > 0) return; // already here: show as is
      img.classList.add("is-wait");
      const done = () => img.classList.add("is-in");
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    };
    const scan = (root: ParentNode) => root.querySelectorAll<HTMLImageElement>(BLUR).forEach(mark);
    scan(document);
    const watch = new MutationObserver((records) => {
      for (const r of records) for (const n of r.addedNodes) {
        if (n instanceof HTMLImageElement) { if (n.matches(BLUR)) mark(n); }
        else if (n instanceof HTMLElement) scan(n);
      }
    });
    watch.observe(document.body, { childList: true, subtree: true });

    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);
    window.addEventListener("blur", onUp);
    document.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeaveDoc);
    return () => {
      watch.disconnect();
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
      window.removeEventListener("blur", onUp);
      document.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeaveDoc);
    };
  }, []);
  return null;
}
