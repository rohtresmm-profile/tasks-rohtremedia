"use client";

// Small dark label for icon buttons (PRODUCTION_UI.md 5.8): shows 250 ms after
// the mouse rests on the button, at once on keyboard focus, and never while
// the button's own popup is open. Put <TooltipGroup> around a toolbar so the
// next label shows straight away when moving along it.
import { cloneElement, useState } from "react";
import {
  FloatingDelayGroup, useDelayGroup, useDismiss, useFloating, useFocus, useHover, useInteractions, useMergeRefs, useRole, useTransitionStatus,
} from "@floating-ui/react";
import { OverlayPortal, POP_OUT, keepPlaced, placementRules, type Side } from "./floating";

const DELAY = { open: 250, close: 60 };

type ChildProps = React.HTMLAttributes<HTMLElement> & { ref?: React.Ref<HTMLElement> };

export function TooltipGroup({ children }: { children: React.ReactNode }) {
  return <FloatingDelayGroup delay={DELAY} timeoutMs={200}>{children}</FloatingDelayGroup>;
}

export function Tooltip({ label, side = "bottom", hint, isName = false, children }: {
  label: string;
  side?: Side;
  /** Keyboard shortcut shown after the label. */
  hint?: string;
  /** The label is the button's name (icon buttons), not extra help. */
  isName?: boolean;
  children: React.ReactElement<ChildProps>;
}) {
  const [open, setOpen] = useState(false);
  const { refs, floatingStyles, context, placement, elements } = useFloating<HTMLElement>({
    open,
    onOpenChange: (next) => setOpen(next && elements.domReference?.getAttribute("aria-expanded") !== "true"),
    placement: side,
    strategy: "fixed",
    transform: false,
    middleware: placementRules(side),
    whileElementsMounted: keepPlaced,
  });
  const { delay, isInstantPhase } = useDelayGroup(context);
  const hover = useHover(context, {
    mouseOnly: true,
    move: false,
    delay: delay || DELAY, // 0 when there is no <TooltipGroup> around it
  });
  const focus = useFocus(context);
  const dismiss = useDismiss(context, { referencePress: true });
  const role = useRole(context, { role: isName ? "label" : "tooltip" });
  const { getReferenceProps, getFloatingProps } = useInteractions([hover, focus, dismiss, role]);
  const { isMounted, status } = useTransitionStatus(context, { duration: { open: 0, close: POP_OUT } });
  const ref = useMergeRefs([refs.setReference, children.props.ref]);

  return (
    <>
      {cloneElement(children, getReferenceProps({ ...children.props, ref } as React.HTMLProps<Element>) as ChildProps)}
      {isMounted && (
        <OverlayPortal>
          <div ref={refs.setFloating} className="ui-tip-pos" style={floatingStyles} {...getFloatingProps()}>
            <div className="ui-tip" data-status={status} data-side={placement.split("-")[0]} data-instant={isInstantPhase || undefined}>
              {label}{hint && <kbd>{hint}</kbd>}
            </div>
          </div>
        </OverlayPortal>
      )}
    </>
  );
}
