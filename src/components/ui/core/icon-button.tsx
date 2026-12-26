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
  /** White square with a thin edge: actions on a row or a window (download, more, close). */
  outlined?: boolean;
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

export function IconButton({ label, icon, size = "sm", outlined = false, selected = false, hint, tooltip = true, tooltipSide = "bottom", loading = false, className, disabled, type = "button", ...rest }: IconButtonProps) {
  const button = (
    <button
      {...rest}
      type={type}
      className={`ui-icon-btn${className ? ` ${className}` : ""}`}
      data-size={size}
      data-outlined={outlined || undefined}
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

/** The same button as a link: download a file, open something in a new tab. */
export function IconLink({ label, icon, size = "sm", outlined = false, tooltip = true, tooltipSide = "bottom", name, ...rest }: Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "className" | "children" | "aria-label"> &
  Pick<IconButtonProps, "label" | "icon" | "size" | "outlined" | "tooltip" | "tooltipSide"> & {
  href: string;
  /** Longer name for screen readers: "Download script.txt". */
  name?: string;
}) {
  const link = <a {...rest} className="ui-icon-btn" data-size={size} data-outlined={outlined || undefined} aria-label={name ?? label}>{icon}</a>;
  return tooltip ? <Tooltip label={label} side={tooltipSide} isName={!name}>{link}</Tooltip> : link;
}
