"use client";

// Sliding marker for tab bars, everywhere in Rohtrello (2026-12-17).
// - Segmented bars (.seg: Developers tabs, People filter, Archived,
//   notifications All/Unread…): a white pill glides to the picked option.
// - The admin tab row (.admin-tabs): the red underline glides along.
// The marker moves the moment you click (before the next page has loaded),
// then follows whichever option the page marks as current. New bars (popups,
// pages loaded later) are picked up automatically.
// On phones a row can be wider than the screen: it scrolls so that the current
// tab or section is in view.
import { useEffect } from "react";

const BARS = [
  { bar: ".seg", on: ".is-on", kind: "pill" },
  { bar: ".admin-tabs", on: ".is-active", kind: "line" },
  { bar: ".card-dock", on: ".is-on", kind: "pill" },
  { bar: ".bv-seg", on: ".is-on", kind: "pill" },
] as const;

// rows without a marker of ours that turn into a swipeable row on phones
const ROWS = ".pg-nav, .bd-au-side";

function reveal(bar: HTMLElement, item: HTMLElement | null, animate: boolean) {
  if (!item || bar.scrollWidth <= bar.clientWidth) return;
  const b = bar.getBoundingClientRect(), i = item.getBoundingClientRect();
  const still = !animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  bar.scrollTo({ left: bar.scrollLeft + i.left - b.left - (b.width - i.width) / 2, behavior: still ? "instant" : "smooth" });
}

type Bar = HTMLElement & { __slider?: { pill: HTMLSpanElement; sync: (to?: HTMLElement | null, animate?: boolean) => void } };

function attach(bar: Bar, on: string, kind: string) {
  if (bar.__slider) return bar.__slider.sync(undefined, true);
  const pill = document.createElement("span");
  pill.className = `tab-slider tab-slider-${kind}`;
  pill.setAttribute("aria-hidden", "true");
  bar.prepend(pill);
  bar.classList.add("has-slider");

  const sync = (to?: HTMLElement | null, animate = true) => {
    const item = to ?? bar.querySelector<HTMLElement>(`:scope > ${on}`);
    if (!item) { pill.style.opacity = "0"; return; }
    if (!animate) pill.classList.add("no-anim");
    pill.style.opacity = "1";
    pill.style.width = `${item.offsetWidth}px`;
    pill.style.height = kind === "pill" ? `${item.offsetHeight}px` : "";
    pill.style.transform = `translate(${item.offsetLeft}px, ${kind === "pill" ? item.offsetTop : 0}px)`;
    if (!animate) { void pill.offsetWidth; pill.classList.remove("no-anim"); }
    if (kind === "line") reveal(bar, item, animate);
  };
  bar.__slider = { pill, sync };
  sync(undefined, false);

  // move at once on click; the page then confirms it
  let clickedAt = 0;
  bar.addEventListener("click", (e) => {
    clickedAt = performance.now();
    const item = (e.target as Element).closest<HTMLElement>("a, button");
    if (item && item.parentElement === bar && !(item as HTMLButtonElement).disabled) sync(item, true);
  });
  // follow the current option when the page changes it; keep it right on resize
  new MutationObserver(() => sync(undefined, true)).observe(bar, { attributes: true, subtree: true, attributeFilter: ["class", "aria-current", "aria-selected"] });
  // a bar that changes size right after a click (a label turning bold) still glides;
  // only a real resize (window, layout) snaps the marker into place
  new ResizeObserver(() => sync(undefined, performance.now() - clickedAt < 600)).observe(bar);
}

export function TabSlider() {
  useEffect(() => {
    const seen = new WeakSet<HTMLElement>();
    const watchers: MutationObserver[] = [];
    const scan = () => {
      for (const b of BARS) document.querySelectorAll<Bar>(b.bar).forEach((el) => { if (!el.__slider) attach(el, b.on, b.kind); });
      document.querySelectorAll<HTMLElement>(ROWS).forEach((row) => {
        if (seen.has(row)) return;
        seen.add(row);
        const show = (animate: boolean) => reveal(row, row.querySelector<HTMLElement>("[aria-current]"), animate);
        show(false);
        const w = new MutationObserver(() => show(true));
        w.observe(row, { attributes: true, subtree: true, attributeFilter: ["aria-current"] });
        watchers.push(w);
      });
    };
    scan();
    let frame = 0;
    const mo = new MutationObserver(() => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; scan(); }); });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { mo.disconnect(); watchers.forEach((w) => w.disconnect()); if (frame) cancelAnimationFrame(frame); };
  }, []);
  return null;
}
