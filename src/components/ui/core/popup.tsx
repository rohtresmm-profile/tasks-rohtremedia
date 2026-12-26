"use client";

// The shared engine under Popover and Menu: opening and closing, placement,
// focus, Esc and outside clicks, fading, and the bottom sheet on phones.
// Not used directly by screens; use <Popover> or <Menu>.
import { cloneElement, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  FloatingFocusManager, FloatingNode, useClick, useDismiss, useFloating, useFloatingNodeId, useFloatingParentNodeId, useMergeRefs,
  useTransitionStatus,
} from "@floating-ui/react";
import { EDGE, GAP, OverlayPortal, POP_OUT, TOP_ONLY, keepPlaced, naturalHeight, placementRules, toPlacement, usePhone, type Align, type Side } from "./floating";
import { PopupFrame, firstField, useSteps, type Steps } from "./steps";

type TriggerProps = React.HTMLAttributes<HTMLElement> & { ref?: React.Ref<HTMLElement> };

export type PopupOpening = {
  /** The button that opens it. The popup handles clicks, focus and labels on it. */
  trigger?: React.ReactElement;
  /** Instead of `trigger`: the element it hangs on, when the screen keeps track of what is open. */
  anchor?: HTMLElement | null;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** With `anchor` and no `open`: the screen shows the popup while it is open and removes it here, after the fade. */
  onClose?: () => void;
  side?: Side;
  align?: Align;
  /** Line up with this element instead of the button (quick edit: beside its menu, never over it). */
  alignTo?: HTMLElement | null;
};

/** A button low on the page: scroll its page up just enough, once, so the popup opens below it. */
function makeRoomBelow(anchor: Element, floating: HTMLElement) {
  const missing = Math.min(naturalHeight(floating), 320) - (window.innerHeight - EDGE - GAP - anchor.getBoundingClientRect().bottom);
  if (missing <= 0) return;
  let page: Element | null = anchor;
  while (page) {
    const style = getComputedStyle(page);
    if (style.position === "fixed") return; // a bar that does not scroll with the page
    if (page !== anchor && /(auto|scroll)/.test(style.overflowY) && page.scrollHeight > page.clientHeight) break;
    page = page.parentElement;
  }
  if (!page || page.closest("#ui-overlays")) return;
  page.scrollTop += Math.min(missing, page.scrollHeight - page.clientHeight - page.scrollTop);
}

export function usePopupEngine({ trigger, anchor, open: openProp, onOpenChange, onClose, side = "bottom", align = "start", alignTo }: PopupOpening) {
  const phone = usePhone();
  const nodeId = useFloatingNodeId();
  const nested = useFloatingParentNodeId() !== null;
  const removedByScreen = !trigger && openProp === undefined;
  const [inner, setInner] = useState(removedByScreen);
  const open = openProp ?? inner;
  const nav = useSteps();

  const { refs, floatingStyles, context, placement, elements } = useFloating<HTMLElement>({
    nodeId,
    open,
    onOpenChange: (next) => { if (openProp === undefined) setInner(next); onOpenChange?.(next); },
    placement: toPlacement(side, align),
    strategy: "fixed",
    transform: false,
    middleware: phone ? [] : placementRules(side),
    whileElementsMounted: phone ? undefined : keepPlaced,
    elements: anchor ? { reference: anchor } : undefined,
  });
  const { isMounted, status } = useTransitionStatus(context, { duration: { open: 0, close: POP_OUT } });

  const { setPositionReference } = refs;
  useLayoutEffect(() => { if (alignTo) setPositionReference(alignTo); }, [alignTo, setPositionReference]);

  const { domReference, floating } = elements;
  useLayoutEffect(() => {
    if (open && !phone && side === "bottom" && !alignTo && domReference && floating) makeRoomBelow(domReference, floating);
  }, [open, phone, side, alignTo, domReference, floating]);

  // Start at the first screen again next time.
  const { reset } = nav;
  useEffect(() => { if (!isMounted) reset(); }, [isMounted, reset]);

  const done = useRef(onClose);
  useEffect(() => { done.current = onClose; });
  useEffect(() => { if (removedByScreen && !open && !isMounted) done.current?.(); }, [removedByScreen, open, isMounted]);

  // The screen's own click handler would remove the popup at once; fade it out first.
  const { onOpenChange: change } = context;
  useEffect(() => {
    if (!removedByScreen || !anchor || !open) return;
    const onClick = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); change(false, e, "click"); };
    anchor.addEventListener("click", onClick, true);
    return () => anchor.removeEventListener("click", onClick, true);
  }, [removedByScreen, anchor, open, change]);

  const click = useClick(context, { enabled: Boolean(trigger) });
  const dismiss = useDismiss(context, {
    bubbles: TOP_ONLY,
    // The old popups and dropdown lists are not part of this tree; a click in one is not "outside".
    outsidePress: (e) => !(e.target as Element | null)?.closest?.(".rt-options, .pop, .ui-toast"),
  });
  const triggerRef = useMergeRefs([refs.setReference, (trigger as React.ReactElement<TriggerProps> | undefined)?.props.ref]);

  return {
    phone, nested, nodeId, nav, open, isMounted, status, context, placement, floatingStyles,
    setFloating: refs.setFloating, triggerRef, click, dismiss,
    close: () => context.onOpenChange(false),
  };
}
export type PopupEngine = ReturnType<typeof usePopupEngine>;

/** The trigger with everything it needs to open the popup. */
export function PopupTrigger({ engine, trigger, getProps }: {
  engine: PopupEngine;
  trigger?: React.ReactElement;
  getProps: (own?: React.HTMLProps<Element>) => Record<string, unknown>;
}) {
  if (!trigger) return null;
  const el = trigger as React.ReactElement<TriggerProps>;
  const props = getProps({ ...el.props, ref: engine.triggerRef } as React.HTMLProps<Element>) as TriggerProps;
  // It stays a button, also inside a dialog or another popup (Floating UI would call it a menu row there).
  return cloneElement(el, { ...props, role: el.props.role });
}

export function PopupBox({ engine, getProps, title, label, width, size, headless, flush, footer, steps, className, children }: {
  engine: PopupEngine;
  getProps: (own?: React.HTMLProps<HTMLElement>) => Record<string, unknown>;
  title?: string;
  /** Name for screen readers when there is no visible title. */
  label?: string;
  width?: number;
  size: "sm" | "md" | "lg";
  headless?: boolean;
  flush?: boolean;
  footer?: React.ReactNode;
  steps?: Steps;
  className?: string;
  children: React.ReactNode;
}) {
  const { phone, nested, nodeId, nav, isMounted, status, context, placement, floatingStyles, setFloating, close } = engine;
  const titleId = useId();
  const first = useRef<HTMLElement | null>(null);
  const [side, align = "center"] = placement.split("-");
  const step = nav.step ? steps?.[nav.step] : null;
  const titled = step ? !step.bare : Boolean(title && !headless);

  const box = (
    <div
      ref={setFloating}
      className="ui-pop-pos"
      data-sheet={phone || undefined}
      data-nested={nested || undefined}
      style={phone ? undefined : floatingStyles}
      {...getProps()}
      aria-labelledby={titled ? titleId : undefined}
      aria-label={titled ? undefined : step?.title ?? label ?? title}
    >
      <div
        ref={(el) => { first.current = phone ? null : firstField(el); }}
        className={`ui-pop${className ? ` ${className}` : ""}`}
        data-ui-box=""
        data-size={size}
        data-status={status}
        data-side={side}
        data-align={align}
        data-sheet={phone || undefined}
        style={width ? ({ "--ui-pop-w": `${width}px` } as React.CSSProperties) : undefined}
      >
        <PopupFrame nav={nav} steps={steps} title={title} titleId={titleId} headless={headless} flush={flush} footer={footer} onClose={close}>{children}</PopupFrame>
      </div>
    </div>
  );

  return (
    <FloatingNode id={nodeId}>
      {isMounted && (
        <OverlayPortal>
          <FloatingFocusManager context={context} modal={phone} initialFocus={first}>
            {phone ? <div className="ui-sheet-layer" data-status={status}>{box}</div> : box}
          </FloatingFocusManager>
        </OverlayPortal>
      )}
    </FloatingNode>
  );
}
