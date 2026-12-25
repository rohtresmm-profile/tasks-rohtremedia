"use client";

// Dropdown field (PRODUCTION_UI.md 5.8). Same props as the old
// src/components/ui/select.tsx, so a screen only changes its import.
// - In a form: give it a `name` and it submits like a normal select.
// - For instant actions: `value` + `onChange`.
// - Keyboard: Enter, Space or an arrow opens; arrows, Home, End and letters
//   move; Enter or Space picks; Esc closes.
import { useRef, useState } from "react";
import {
  FloatingFocusManager, FloatingNode, useClick, useDismiss, useFloating, useFloatingNodeId, useFloatingParentNodeId, useInteractions,
  useListNavigation, useRole, useTransitionStatus, useTypeahead,
} from "@floating-ui/react";
import { IconCheck, IconChevron } from "@/components/icons";
import { OverlayPortal, OverlayTree, POP_OUT, TOP_ONLY, keepPlaced, placementRules } from "./floating";

export type Option = { value: string; label: string; hint?: string; disabled?: boolean };

export type SelectProps = {
  options: Option[];
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  ariaLabel: string;
  disabled?: boolean;
  /** sm 32 (rows, popups) · md 40 (pages, forms), as before */
  size?: "sm" | "md";
  className?: string;
};

export function Select(props: SelectProps) {
  return <OverlayTree><SelectBody {...props} /></OverlayTree>;
}

function SelectBody({ options, name, value, defaultValue = "", onChange, placeholder = "Choose…", ariaLabel, disabled, size = "md", className }: SelectProps) {
  const [inner, setInner] = useState(defaultValue);
  const current = value ?? inner;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const items = useRef<(HTMLElement | null)[]>([]);
  const labels = useRef<(string | null)[]>([]);
  const isTyping = useRef(false);
  const selectedIndex = options.findIndex((o) => o.value === current);
  const selected = options[selectedIndex] as Option | undefined;

  const nodeId = useFloatingNodeId();
  const nested = useFloatingParentNodeId() !== null;
  const { refs, floatingStyles, context, placement } = useFloating<HTMLElement>({
    nodeId,
    open,
    onOpenChange: setOpen,
    placement: "bottom-start",
    strategy: "fixed",
    transform: false,
    middleware: placementRules("bottom"),
    whileElementsMounted: keepPlaced,
  });
  const { isMounted, status } = useTransitionStatus(context, { duration: { open: 0, close: POP_OUT } });

  const click = useClick(context);
  const dismiss = useDismiss(context, { bubbles: TOP_ONLY });
  const role = useRole(context, { role: "select" });
  const list = useListNavigation(context, {
    listRef: items,
    activeIndex: active,
    selectedIndex: selectedIndex >= 0 ? selectedIndex : null,
    onNavigate: setActive,
    loop: true,
  });
  const typing = useTypeahead(context, {
    listRef: labels,
    activeIndex: active,
    selectedIndex: selectedIndex >= 0 ? selectedIndex : null,
    onMatch: setActive,
    onTypingChange: (now) => { isTyping.current = now; },
    enabled: open, // a letter on a closed dropdown never changes the value
  });
  const { getReferenceProps, getFloatingProps, getItemProps } = useInteractions([click, dismiss, role, list, typing]);

  function pick(o: Option) {
    if (o.disabled) return;
    if (value === undefined) setInner(o.value);
    onChange?.(o.value);
    setOpen(false);
  }

  return (
    <>
      {name && <input type="hidden" name={name} value={current} />}
      <button
        type="button"
        ref={refs.setReference}
        disabled={disabled}
        {...getReferenceProps()}
        className={`ui-select${className ? ` ${className}` : ""}`}
        data-size={size}
        data-open={open || undefined}
        data-empty={!selected || undefined}
        aria-label={`${ariaLabel}: ${selected?.label ?? placeholder}`}
      >
        <span className="ui-select-label">{selected?.label ?? placeholder}</span>
        <IconChevron size={16} className="ui-select-caret" />
      </button>
      <FloatingNode id={nodeId}>
        {isMounted && (
          <OverlayPortal>
            <FloatingFocusManager context={context} modal={false}>
              <div ref={refs.setFloating} className="ui-pop-pos" data-nested={nested || undefined} style={floatingStyles} {...getFloatingProps()} aria-label={ariaLabel}>
                <div className="ui-pop ui-options" data-ui-box="" data-status={status} data-side={placement.split("-")[0]} data-align="start" data-hints={options.some((o) => o.hint) || undefined}>
                  <div className="ui-options-list" data-ui-scroll="">
                    {options.map((o, i) => (
                      <div
                        key={o.value}
                        ref={(el) => { items.current[i] = el; labels.current[i] = o.disabled ? null : o.label; }}
                        className="ui-row"
                        data-active={(active === i && !o.disabled) || undefined}
                        data-selected={i === selectedIndex || undefined}
                        aria-disabled={o.disabled || undefined}
                        {...getItemProps({
                          active: active === i,
                          selected: i === selectedIndex,
                          tabIndex: active === i ? 0 : -1,
                          onClick: () => pick(o),
                          onKeyDown: (e: React.KeyboardEvent) => {
                            if (e.key === "Enter" || (e.key === " " && !isTyping.current)) { e.preventDefault(); pick(o); }
                          },
                        } as React.HTMLProps<HTMLElement> & { active: boolean; selected: boolean })}
                      >
                        <span className="ui-row-text"><span>{o.label}</span>{o.hint && <small>{o.hint}</small>}</span>
                        <span className="ui-row-tick" data-on={i === selectedIndex || undefined}><IconCheck size={16} /></span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </FloatingFocusManager>
          </OverlayPortal>
        )}
      </FloatingNode>
    </>
  );
}
