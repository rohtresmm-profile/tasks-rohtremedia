"use client";

// A small box attached to a button (PRODUCTION_UI.md 5.8). Two ways to use it:
//   <Popover trigger={<Button>Labels</Button>} title="Labels">…</Popover>
//   <Popover anchor={buttonElement} onClose={…} title="Labels">…</Popover>
// The second is for popups opened from somewhere else than their own button.
// Inside it, usePopup() gives close(), go("step") and back(); see steps.tsx.
import { useInteractions, useRole } from "@floating-ui/react";
import { OverlayTree } from "./floating";
import { PopupBox, PopupTrigger, usePopupEngine, type PopupOpening } from "./popup";
import type { Steps } from "./steps";

export type PopoverProps = PopupOpening & {
  title?: string;
  /** Name for screen readers when there is no title. */
  label?: string;
  /** sm 280 · md 320 · lg 400 */
  size?: "sm" | "md" | "lg";
  /** Only when none of the three sizes fits the content. */
  width?: number;
  /** Second screens inside the same popup. */
  steps?: Steps;
  /** Content brings its own padding (lists of rows). */
  flush?: boolean;
  /** Stays at the bottom while the content scrolls. */
  footer?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
};

export function Popover(props: PopoverProps) {
  if (!props.trigger && !props.anchor) return null;
  return <OverlayTree><PopoverBody {...props} /></OverlayTree>;
}

function PopoverBody({ title, label, size = "md", width, steps, flush, footer, className, children, ...opening }: PopoverProps) {
  const engine = usePopupEngine(opening);
  const role = useRole(engine.context, { role: "dialog" });
  const { getReferenceProps, getFloatingProps } = useInteractions([engine.click, engine.dismiss, role]);
  return (
    <>
      <PopupTrigger engine={engine} trigger={opening.trigger} getProps={getReferenceProps} />
      <PopupBox engine={engine} getProps={getFloatingProps} title={title} label={label} size={size} width={width} steps={steps} flush={flush} footer={footer} className={className}>
        {children}
      </PopupBox>
    </>
  );
}
