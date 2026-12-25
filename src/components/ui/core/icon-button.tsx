"use client";

// A button that is only an icon (PRODUCTION_UI.md 5.6). On hover the icon turns
// darker; there is never a square behind it. The label is required: it is the
// button's name for screen readers and shows as a tooltip.
import { Tooltip } from "./tooltip";
import type { Side } from "./floating";

export type IconButtonProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children" | "aria-label"> & {
  label: string;
  /** 16px for sm, 18px for md and lg. */
  icon: React.ReactNode;
  size?: "sm" | "md" | "lg";
  /** The thing it controls is on (starred, filter active): brand red icon. */
  selected?: boolean;
  /** Keyboard shortcut shown in the tooltip. */
  hint?: string;
  tooltip?: boolean;
  tooltipSide?: Side;
  loading?: boolean;
  className?: string;
  ref?: React.Ref<HTMLButtonElement>;
};

export function IconButton({ label, icon, size = "sm", selected = false, hint, tooltip = true, tooltipSide = "bottom", loading = false, className, disabled, type = "button", ...rest }: IconButtonProps) {
  const button = (
    <button
      {...rest}
      type={type}
      className={`ui-icon-btn${className ? ` ${className}` : ""}`}
      data-size={size}
      data-selected={selected || undefined}
      aria-label={label}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-loading={loading ? "true" : undefined}
    >
      {icon}
    </button>
  );
  return tooltip ? <Tooltip label={label} hint={hint} side={tooltipSide} isName>{button}</Tooltip> : button;
}
