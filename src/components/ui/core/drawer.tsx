"use client";

// A panel that slides in from the side (PRODUCTION_UI.md 5.8): board menu,
// Power-Ups. Pages inside it are steps with a back arrow (see steps.tsx).
// Below 768px it comes up from the bottom as a sheet.
import { useEffect, useId, useRef } from "react";
import { FloatingFocusManager, FloatingNode, FloatingOverlay, useDismiss, useFloating, useFloatingNodeId, useInteractions, useRole, useTransitionStatus } from "@floating-ui/react";
import { OverlayPortal, OverlayTree, PANEL_OUT, TOP_ONLY, usePhone } from "./floating";
import { PopupFrame, firstField, useSteps, type Steps } from "./steps";

export type DrawerProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  side?: "right" | "left";
  /** md 360 · lg 480 */
  size?: "md" | "lg";
  steps?: Steps;
  flush?: boolean;
  className?: string;
  children: React.ReactNode;
};

export function Drawer(props: DrawerProps) {
  return <OverlayTree><DrawerBody {...props} /></OverlayTree>;
}

function DrawerBody({ open, onClose, title, side = "right", size = "md", steps, flush, className, children }: DrawerProps) {
  const phone = usePhone();
  const nav = useSteps();
  const nodeId = useFloatingNodeId();
  const { refs, context } = useFloating<HTMLElement>({ nodeId, open, onOpenChange: (next) => { if (!next) onClose(); } });
  const { isMounted, status } = useTransitionStatus(context, { duration: { open: 0, close: PANEL_OUT } });
  const dismiss = useDismiss(context, {
    bubbles: TOP_ONLY,
    outsidePress: (e) => !(e.target as Element | null)?.closest?.(".rt-options, .pop, .ui-toast"),
  });
  const role = useRole(context, { role: "dialog" });
  const { getFloatingProps } = useInteractions([dismiss, role]);
  const id = useId();
  const first = useRef<HTMLElement | null>(null);

  const { reset } = nav;
  useEffect(() => { if (!isMounted) reset(); }, [isMounted, reset]);

  return (
    <FloatingNode id={nodeId}>
      {isMounted && (
        <OverlayPortal>
          <FloatingOverlay lockScroll className="ui-drawer-layer" data-status={status} data-side={side} style={{ overflow: "hidden" }}>
            <FloatingFocusManager context={context} initialFocus={first}>
              <div
                ref={refs.setFloating}
                {...getFloatingProps()}
                className={`ui-drawer${className ? ` ${className}` : ""}`}
                data-ui-box=""
                data-size={size}
                data-side={side}
                data-status={status}
                aria-modal="true"
                aria-labelledby={`${id}-title`}
              >
                <div className="ui-drawer-in" ref={(el) => { first.current = phone ? null : firstField(el); }}>
                  <PopupFrame nav={nav} steps={steps} title={title} titleId={`${id}-title`} flush={flush} onClose={onClose}>{children}</PopupFrame>
                </div>
              </div>
            </FloatingFocusManager>
          </FloatingOverlay>
        </OverlayPortal>
      )}
    </FloatingNode>
  );
}
