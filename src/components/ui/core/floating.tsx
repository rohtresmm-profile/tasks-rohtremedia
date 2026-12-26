"use client";

// Shared rules for everything that floats (PRODUCTION_UI.md 5.7 to 5.9):
// where it opens, how it stays inside the window, how it fades in and out,
// and which layer it sits on. Popover, Menu, Select and Tooltip all use this,
// so they behave the same everywhere.
import { useCallback, useSyncExternalStore } from "react";
import {
  FloatingPortal, FloatingTree, autoUpdate, detectOverflow, flip, offset, shift, size, useFloatingParentNodeId,
  type Middleware, type Placement,
} from "@floating-ui/react";

/** Overlays stay this far inside the window (--ui-edge). */
export const EDGE = 8;
/** Space between the button and its popup. */
export const GAP = 6;
/** Closing times in ms; the same numbers as --ui-dur-pop-out and --ui-dur-panel-out. */
export const POP_OUT = 110;
export const PANEL_OUT = 160;
/** A popup stays under its button while it has at least this much room there. */
const FAIR_ROOM = 200;

export type Side = "bottom" | "top" | "right" | "left";
export type Align = "start" | "center" | "end";

export const toPlacement = (side: Side, align: Align): Placement => (align === "center" ? side : `${side}-${align}`);

/** Full height of the popup's content, even while its body is scrolling. */
export function naturalHeight(floating: HTMLElement): number {
  const box = floating.firstElementChild as HTMLElement | null;
  if (!box) return floating.offsetHeight;
  const body = box.querySelector<HTMLElement>("[data-ui-scroll]");
  return body ? box.offsetHeight - body.clientHeight + body.scrollHeight : box.offsetHeight;
}

/** Opens below; goes above only when there is really no room below and more room above. */
const flipWhenTight: Middleware = {
  name: "flipWhenTight",
  async fn(state) {
    const [side, align] = state.placement.split("-") as [Side, Align | undefined];
    if ((side !== "bottom" && side !== "top") || state.middlewareData.flipWhenTight?.done) return {};
    const over = await detectOverflow(state, { padding: EDGE });
    const height = state.rects.floating.height;
    const here = height - over[side];
    const opposite: Side = side === "bottom" ? "top" : "bottom";
    // Room on the other side of the button: everything the window has, minus this side, the button and both gaps.
    const total = window.innerHeight - EDGE * 2;
    const there = total - here - state.rects.reference.height - GAP * 2;
    const want = naturalHeight(state.elements.floating);
    const tight = want > here && here < Math.min(want, FAIR_ROOM) && there > here;
    return tight
      ? { data: { done: true }, reset: { placement: (align ? `${opposite}-${align}` : opposite) as Placement } }
      : { data: { done: true } };
  },
};

/** The one placement recipe. Sets --ui-avail-h, --ui-avail-w and --ui-anchor-w for the CSS. */
export function placementRules(side: Side): Middleware[] {
  const sideways = side === "left" || side === "right";
  return [
    offset(GAP),
    sideways ? flip({ padding: EDGE, crossAxis: false, fallbackAxisSideDirection: "end" }) : flipWhenTight,
    shift({ padding: EDGE }),
    size({
      padding: EDGE,
      apply({ availableHeight, availableWidth, rects, elements }) {
        const s = elements.floating.style;
        s.setProperty("--ui-avail-h", `${Math.max(0, Math.floor(availableHeight))}px`);
        s.setProperty("--ui-avail-w", `${Math.max(0, Math.floor(availableWidth))}px`);
        s.setProperty("--ui-anchor-w", `${Math.round(rects.reference.width)}px`);
      },
    }),
  ];
}

/** Follows its button while the page moves. If the button disappears (the label it hung on was removed), it stays where it is. */
export const keepPlaced: typeof autoUpdate = (reference, floating, update, options) =>
  autoUpdate(reference, floating, () => { if (!(reference instanceof Element) || reference.isConnected) update(); }, options);

/** Esc or one click outside closes only the top one: a dropdown list first, then its popup, then the dialog. */
export const TOP_ONLY = { escapeKey: false, outsidePress: false };

const PHONE = "(max-width: 767px)";
/** True on phones (below 768px), where popups become bottom sheets. */
export function usePhone(): boolean {
  const subscribe = useCallback((cb: () => void) => {
    const m = window.matchMedia(PHONE);
    m.addEventListener("change", cb);
    return () => m.removeEventListener("change", cb);
  }, []);
  return useSyncExternalStore(subscribe, () => window.matchMedia(PHONE).matches, () => false);
}

/** All overlays live in one place at the end of the page, so nothing can cut them off or cover them. */
export function OverlayPortal({ children }: { children: React.ReactNode }) {
  return <FloatingPortal id="ui-overlays">{children}</FloatingPortal>;
}

/** Esc and outside clicks close only the top popup: popups inside popups need one shared tree. */
export function OverlayTree({ children }: { children: React.ReactNode }) {
  const parent = useFloatingParentNodeId();
  return parent === null ? <FloatingTree>{children}</FloatingTree> : <>{children}</>;
}
