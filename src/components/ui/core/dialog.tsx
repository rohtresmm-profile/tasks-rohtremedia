"use client";

// A box in the middle of the screen with the page dimmed behind it
// (PRODUCTION_UI.md 5.8). Focus moves inside, stays inside, and goes back to
// the button that opened it. Esc, × and a click on the dimmed page close it.
// Long content scrolls inside the box; the title and the buttons stay put.
// On phones it fills the screen.
import { useId, useMemo, useRef } from "react";
import { FloatingFocusManager, FloatingNode, FloatingOverlay, useDismiss, useFloating, useFloatingNodeId, useInteractions, useRole, useTransitionStatus } from "@floating-ui/react";
import { IconClose } from "@/components/icons";
import { OverlayPortal, OverlayTree, PANEL_OUT, TOP_ONLY, usePhone } from "./floating";
import { IconButton } from "./icon-button";
import { PopupProvider, firstField } from "./steps";

export type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  /** One grey line under the title. */
  description?: React.ReactNode;
  /** sm 400 (questions) · md 560 (forms) · lg 760 · xl 1040 */
  size?: "sm" | "md" | "lg" | "xl";
  /** Buttons at the bottom right: Cancel first, the main action last. */
  footer?: React.ReactNode;
  /** A question that needs an answer ("Delete for good?"): a click outside does not close it. */
  question?: boolean;
  /** For windows with screens inside: go one screen back and return true; the window then stays open. */
  onEsc?: () => boolean;
  className?: string;
  children?: React.ReactNode;
};

export function Dialog(props: DialogProps) {
  return <OverlayTree><DialogBody {...props} /></OverlayTree>;
}

function DialogBody({ open, onClose, title, description, size = "md", footer, question = false, onEsc, className, children }: DialogProps) {
  const phone = usePhone();
  const nodeId = useFloatingNodeId();
  const { refs, context } = useFloating<HTMLElement>({ nodeId, open, onOpenChange: (next, _e, why) => { if (!next && !(why === "escape-key" && onEsc?.())) onClose(); } });
  const { isMounted, status } = useTransitionStatus(context, { duration: { open: 0, close: PANEL_OUT } });
  const dismiss = useDismiss(context, {
    bubbles: TOP_ONLY,
    outsidePress: (e) => !question && !(e.target as Element | null)?.closest?.(".rt-options, .pop, .ui-toast"),
  });
  const role = useRole(context, { role: question ? "alertdialog" : "dialog" });
  const { getFloatingProps } = useInteractions([dismiss, role]);
  const id = useId();
  const first = useRef<HTMLElement | null>(null);
  const api = useMemo(() => ({ step: null, go: () => {}, back: () => {}, close: onClose }), [onClose]);

  return (
    <FloatingNode id={nodeId}>
      {isMounted && (
        <OverlayPortal>
          <FloatingOverlay lockScroll className="ui-dialog-layer" data-status={status}>
            <FloatingFocusManager context={context} initialFocus={first}>
              <div
                ref={refs.setFloating}
                {...getFloatingProps()}
                className={`ui-dialog${className ? ` ${className}` : ""}`}
                data-size={size}
                data-status={status}
                aria-modal="true"
                aria-labelledby={`${id}-title`}
                aria-describedby={description ? `${id}-text` : undefined}
              >
                <PopupProvider value={api}>
                  <header className="ui-dialog-head">
                    <div>
                      <h2 id={`${id}-title`}>{title}</h2>
                      {description && <p id={`${id}-text`}>{description}</p>}
                    </div>
                    <IconButton label="Close" tooltip={false} size="md" icon={<IconClose size={18} />} onClick={onClose} />
                  </header>
                  {children && <div className="ui-dialog-body" ref={(el) => { first.current = phone ? null : firstField(el); }}>{children}</div>}
                  {footer && <footer className="ui-dialog-foot">{footer}</footer>}
                </PopupProvider>
              </div>
            </FloatingFocusManager>
          </FloatingOverlay>
        </OverlayPortal>
      )}
    </FloatingNode>
  );
}
