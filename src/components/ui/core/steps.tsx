"use client";

// Steps inside one popup (PRODUCTION_UI.md 5.8): a second screen replaces the
// popup's content, with a back arrow and its own title, instead of opening
// another popup on top. Used by Popover, Menu and Drawer.
//   const popup = usePopup();
//   popup.go("copy")   opens that step      popup.back()   one step back
//   popup.close()      closes the popup
// Earlier steps stay mounted while hidden, so typed text, scroll position and
// focus are still there when you come back.
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { IconBack, IconClose } from "@/components/icons";
import { IconButton } from "./icon-button";

export type Steps = Record<string, {
  title: string;
  content: React.ReactNode;
  /** The content brings its own heading (labels, "Delete for good?"). */
  bare?: boolean;
}>;

type PopupApi = { step: string | null; go: (step: string) => void; back: () => void; close: () => void };
const none = () => {};
const PopupContext = createContext<PopupApi>({ step: null, go: none, back: none, close: none });
export const PopupProvider = PopupContext.Provider;
export const usePopup = () => useContext(PopupContext);

const FIELD = 'input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]):not(:disabled), textarea:not(:disabled)';
/** Where focus goes first: what asks for it, else the first text field. */
export const firstField = (root: HTMLElement | null) =>
  root?.querySelector<HTMLElement>("[data-autofocus]") ?? root?.querySelector<HTMLElement>(FIELD) ?? null;

type Leaving = { height: number; from: HTMLElement | null; scroll: number };

export function useSteps() {
  const [trail, setTrail] = useState<string[]>([]);
  const [direction, setDirection] = useState<"forward" | "back" | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const left = useRef<Leaving[]>([]);          // where we were on every earlier step
  const change = useRef<{ height: number; to: Leaving | null } | null>(null);

  const box = () => body.current?.closest<HTMLElement>("[data-ui-box]") ?? null;
  const go = useCallback((step: string) => {
    const height = box()?.offsetHeight ?? 0;
    left.current.push({ height, from: document.activeElement as HTMLElement | null, scroll: body.current?.scrollTop ?? 0 });
    change.current = { height, to: null };
    setDirection("forward");
    setTrail((t) => [...t, step]);
  }, []);
  const back = useCallback(() => {
    change.current = { height: box()?.offsetHeight ?? 0, to: left.current.pop() ?? null };
    setDirection("back");
    setTrail((t) => t.slice(0, -1));
  }, []);
  const reset = useCallback(() => {
    left.current = [];
    change.current = null;
    setDirection(null);
    setTrail((t) => (t.length ? [] : t));
  }, []);

  // After the content has changed: scroll, focus, and glide the popup to its new height.
  useLayoutEffect(() => {
    const was = change.current;
    const el = body.current;
    if (!was || !el) return;
    change.current = null;
    el.scrollTop = was.to?.scroll ?? 0;
    const view = el.querySelector<HTMLElement>(":scope > .ui-view:not([hidden])");
    const target = was.to?.from ?? firstField(view) ?? box()?.querySelector<HTMLElement>("[data-ui-back]");
    target?.focus({ preventScroll: true });

    const panel = box();
    if (!panel || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    panel.getAnimations().forEach((a) => { if (a.id === "ui-step") a.cancel(); });
    const height = panel.offsetHeight;
    if (Math.abs(height - was.height) < 2) return;
    panel.dataset.gliding = "";
    const glide = panel.animate([{ height: `${was.height}px` }, { height: `${height}px` }],
      { id: "ui-step", duration: 160, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    const done = () => { if (!panel.getAnimations().some((a) => a.id === "ui-step" && a.playState === "running")) delete panel.dataset.gliding; };
    glide.onfinish = done;
    glide.oncancel = done;
  }, [trail]);

  return useMemo(() => ({ trail, step: trail.at(-1) ?? null, direction, body, go, back, reset }), [trail, direction, go, back, reset]);
}
export type StepsState = ReturnType<typeof useSteps>;

/** Header (title left, × right) and the scrolling body with its steps. */
export function PopupFrame({ nav, steps, title, titleId, headless = false, flush = false, footer, onClose, children }: {
  nav: StepsState;
  steps?: Steps;
  title?: string;
  titleId?: string;
  /** No header on the first screen (menus). Steps always have one. */
  headless?: boolean;
  /** No padding around the content (menus and lists bring their own). */
  flush?: boolean;
  /** Stays at the bottom of the first screen while the content scrolls (main button of a form). */
  footer?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const now = nav.step ? steps?.[nav.step] : null;
  const heading = now ? now.title : title;
  const api = useMemo(() => ({ step: nav.step, go: nav.go, back: nav.back, close: onClose }), [nav.step, nav.go, nav.back, onClose]);
  return (
    <PopupProvider value={api}>
      {(now ? !now.bare : heading && !headless) && (
        <header className="ui-pop-head">
          {now && <IconButton label="Back" tooltip={false} data-ui-back="" icon={<IconBack size={16} />} onClick={nav.back} />}
          <h2 id={titleId} className="ui-pop-title">{heading}</h2>
          <IconButton label="Close" tooltip={false} icon={<IconClose size={16} />} onClick={onClose} />
        </header>
      )}
      <div ref={nav.body} className="ui-pop-body" data-ui-scroll="">
        <div className="ui-view" data-flush={flush || undefined} data-direction={nav.direction ?? undefined} hidden={nav.step !== null}>{children}</div>
        {nav.trail.map((id, i) => (
          <div key={`${i}-${id}`} className="ui-view" data-direction={nav.direction ?? undefined} hidden={i !== nav.trail.length - 1}>{steps?.[id]?.content}</div>
        ))}
      </div>
      {footer && !now && <footer className="ui-pop-foot">{footer}</footer>}
    </PopupProvider>
  );
}
