// Every button in Rohtrello (PRODUCTION_UI.md 5.4 and 5.6). One look per kind,
// four heights. Give it `href` and it becomes a link that looks the same.
//   primary    red, the main action of a screen or form (one per section)
//   secondary  white with a thin edge
//   danger     red, for the final "Delete for good"
//   quiet      text only, for Cancel and small actions
import Link from "next/link";

export type ButtonKind = "primary" | "secondary" | "danger" | "quiet";
export type ControlSize = "sm" | "md" | "lg" | "xl";

type Look = {
  kind?: ButtonKind;
  /** sm 32 (rows, popups) · md 36 (toolbars) · lg 40 (pages, forms) · xl 48 (landing, sign-in) */
  size?: ControlSize;
  /** Icon before the label, 16px. */
  icon?: React.ReactNode;
  /** Icon after the label, 16px. */
  iconEnd?: React.ReactNode;
  /** Shows a small spinner and keeps the button's size. */
  loading?: boolean;
  /** As wide as its box. */
  full?: boolean;
  /** Red text on a white button: Remove, Archive, Suspend. */
  risky?: boolean;
  className?: string;
};

export type ButtonProps = Look &
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "className"> & { ref?: React.Ref<HTMLButtonElement>; href?: undefined };
export type ButtonLinkProps = Look &
  Omit<React.ComponentProps<typeof Link>, "className"> & { ref?: React.Ref<HTMLAnchorElement> };

export function Button(props: ButtonProps | ButtonLinkProps) {
  const { kind = "secondary", size = "lg", icon, iconEnd, loading = false, full = false, risky = false, className, children, ...rest } = props;
  const look = {
    className: `ui-btn${className ? ` ${className}` : ""}`,
    "data-kind": kind,
    "data-size": size,
    "data-full": full || undefined,
    "data-risky": risky || undefined,
    // Main red buttons lean toward the mouse (motion 05, src/components/motion.tsx).
    "data-magnetic": kind === "primary" && size !== "sm" ? "" : undefined,
  };
  const inside = <>{icon}{children !== undefined && children !== null && <span className="ui-btn-label">{children}</span>}{iconEnd}</>;

  if (rest.href !== undefined) return <Link {...(rest as React.ComponentProps<typeof Link>)} {...look}>{inside}</Link>;
  const { disabled, type = "button", ...button } = rest as Omit<ButtonProps, keyof Look>;
  return (
    <button {...button} {...look} type={type} disabled={disabled || loading} aria-busy={loading || undefined} data-loading={loading ? "true" : undefined}>
      {inside}
    </button>
  );
}
