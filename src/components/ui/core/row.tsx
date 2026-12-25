"use client";

// One row to choose from inside a popover, a menu step or a panel: a person,
// a sort order, an action. Looks exactly like a menu row. In a <Menu> itself
// use <MenuItem>, which also knows the arrow keys.
import Link from "next/link";
import { IconCheck, IconChevron } from "@/components/icons";

export function Row({ icon, media, children, note, end, more = false, checked, open = false, danger = false, disabled = false, href, onClick, title, ref }: {
  icon?: React.ReactNode;
  /** A picture instead of an icon, 28px (avatar, logo). */
  media?: React.ReactNode;
  children: React.ReactNode;
  /** One grey line under the label. */
  note?: string;
  end?: React.ReactNode;
  /** Shows an arrow: opens a next screen. */
  more?: boolean;
  /** A row that can be on or off: shows a tick. */
  checked?: boolean;
  /** Its own popup is open right now. */
  open?: boolean;
  danger?: boolean;
  disabled?: boolean;
  href?: string;
  onClick?: (e: React.MouseEvent<HTMLElement>) => void;
  title?: string;
  ref?: React.Ref<HTMLElement>;
}) {
  const look = {
    className: "ui-row",
    title,
    onClick,
    "data-plain": "",
    "data-open": open || undefined,
    "data-danger": danger || undefined,
    "data-no-loader": "",
  };
  const inside = (
    <>
      {icon && <span className="ui-row-icon">{icon}</span>}
      {media && <span className="ui-row-media">{media}</span>}
      <span className="ui-row-text"><span>{children}</span>{note && <small>{note}</small>}</span>
      {end && <span className="ui-row-end">{end}</span>}
      {more && <span className="ui-row-end"><IconChevron size={16} /></span>}
      {checked !== undefined && <span className="ui-row-tick" data-on={checked || undefined}><IconCheck size={16} /></span>}
    </>
  );
  return href
    ? <Link {...look} href={href} scroll={false} ref={ref as React.Ref<HTMLAnchorElement>}>{inside}</Link>
    : <button {...look} type="button" disabled={disabled} aria-pressed={checked} ref={ref as React.Ref<HTMLButtonElement>}>{inside}</button>;
}
