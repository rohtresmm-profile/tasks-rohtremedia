"use client";

// A list of actions on a button (PRODUCTION_UI.md 5.8): board ⋯, list ⋯, avatar.
//   <Menu trigger={<IconButton label="List actions" icon={…} />} label="List actions">
//     <MenuItem icon={…} onSelect={…}>Add card</MenuItem>
//     <MenuItem icon={…} step="copy">Copy list</MenuItem>
//     <MenuLine />
//     <MenuItem icon={…} danger onSelect={…}>Delete</MenuItem>
//   </Menu>
// Arrow keys, Home, End and typing the first letters move through the rows.
import { createContext, useContext, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { FloatingList, useInteractions, useListItem, useListNavigation, useMergeRefs, useRole, useTypeahead } from "@floating-ui/react";
import { IconCheck, IconChevron } from "@/components/icons";
import { OverlayTree } from "./floating";
import { PopupBox, PopupTrigger, usePopupEngine, type PopupOpening } from "./popup";
import { usePopup, type Steps } from "./steps";

export type MenuProps = PopupOpening & {
  /** Name for screen readers. */
  label: string;
  /** A visible heading with a close button, for long menus. */
  title?: string;
  size?: "sm" | "md" | "lg";
  width?: number;
  steps?: Steps;
  className?: string;
  children: React.ReactNode;
};

type ItemProps = (own?: React.HTMLProps<HTMLElement> & { active?: boolean }) => Record<string, unknown>;
const MenuContext = createContext<{ active: number | null; getItemProps: ItemProps }>({ active: null, getItemProps: () => ({}) });

export function Menu(props: MenuProps) {
  if (!props.trigger && !props.anchor) return null;
  return <OverlayTree><MenuBody {...props} /></OverlayTree>;
}

function MenuBody({ label, title, size = "sm", width, steps, className, children, ...opening }: MenuProps) {
  const engine = usePopupEngine(opening);
  const [active, setActive] = useState<number | null>(null);
  const items = useRef<(HTMLElement | null)[]>([]);
  const labels = useRef<(string | null)[]>([]);
  // Inside a step the arrow keys belong to its own fields.
  const listing = engine.nav.step === null;

  const role = useRole(engine.context, { role: listing ? "menu" : "dialog" });
  const list = useListNavigation(engine.context, { listRef: items, activeIndex: active, onNavigate: setActive, loop: true, enabled: listing });
  const typing = useTypeahead(engine.context, { listRef: labels, activeIndex: active, onMatch: setActive, enabled: engine.open && listing });
  const { getReferenceProps, getFloatingProps, getItemProps } = useInteractions([engine.click, engine.dismiss, role, list, typing]);
  const context = useMemo(() => ({ active, getItemProps: getItemProps as ItemProps }), [active, getItemProps]);

  return (
    <>
      <PopupTrigger engine={engine} trigger={opening.trigger} getProps={getReferenceProps} />
      <PopupBox engine={engine} getProps={getFloatingProps} title={title} label={label} size={size} width={width} steps={steps} headless={!title} flush className={className}>
        <MenuContext.Provider value={context}>
          <FloatingList elementsRef={items} labelsRef={labels}>{children}</FloatingList>
        </MenuContext.Provider>
      </PopupBox>
    </>
  );
}

export function MenuItem({ icon, media, children, text, note, shortcut, end, checked, radio = false, danger = false, disabled = false, href, newTab = false, step, keepOpen = false, onSelect, ref: own }: {
  icon?: React.ReactNode;
  /** A picture instead of an icon, 28px (logo, workspace mark). */
  media?: React.ReactNode;
  children: React.ReactNode;
  /** Words to find it by when typing, if the label is not plain text. */
  text?: string;
  /** One grey line under the label. */
  note?: string;
  shortcut?: string;
  /** Small icon at the end of the row. */
  end?: React.ReactNode;
  /** A row that can be on or off: shows a tick. */
  checked?: boolean;
  /** With `checked`: one of a group, only one can be on. */
  radio?: boolean;
  /** Red text: Delete, Remove. */
  danger?: boolean;
  disabled?: boolean;
  /** Opens a page. */
  href?: string;
  /** Opens `href` in a new browser tab (other sites). */
  newTab?: boolean;
  /** Opens this step inside the same popup. */
  step?: string;
  /** Leave the menu open after choosing (rows with a tick). */
  keepOpen?: boolean;
  onSelect?: () => void;
  ref?: React.Ref<HTMLElement>;
}) {
  const { active, getItemProps } = useContext(MenuContext);
  const popup = usePopup();
  const { ref, index } = useListItem({ label: disabled ? null : text ?? (typeof children === "string" ? children : null) });
  const mergedRef = useMergeRefs([ref, own]);
  const isActive = active === index && index !== -1;

  const props = getItemProps({
    tabIndex: isActive ? 0 : -1,
    onClick: (e: React.MouseEvent) => {
      if (disabled) { e.preventDefault(); return; }
      if (step) { popup.go(step); return; }
      onSelect?.();
      if (!keepOpen) popup.close();
    },
  } as React.HTMLProps<HTMLElement>);
  const look = {
    className: "ui-row",
    role: checked === undefined ? "menuitem" : radio ? "menuitemradio" : "menuitemcheckbox",
    "aria-checked": checked,
    "aria-disabled": disabled || undefined,
    "data-active": (isActive && !disabled) || undefined,
    "data-danger": danger || undefined,
  };
  const inside = (
    <>
      {icon && <span className="ui-row-icon">{icon}</span>}
      {media && <span className="ui-row-media">{media}</span>}
      <span className="ui-row-text"><span>{children}</span>{note && <small>{note}</small>}</span>
      {shortcut && <kbd className="ui-row-end">{shortcut}</kbd>}
      {end && <span className="ui-row-end">{end}</span>}
      {step && <span className="ui-row-end"><IconChevron size={16} /></span>}
      {checked !== undefined && <span className="ui-row-tick" data-on={checked || undefined}><IconCheck size={16} /></span>}
    </>
  );
  if (href && newTab && !disabled) {
    return <a {...props} {...look} href={href} target="_blank" rel="noopener noreferrer" ref={mergedRef as React.Ref<HTMLAnchorElement>}>{inside}</a>;
  }
  return href && !disabled
    ? <Link {...props} {...look} href={href} ref={mergedRef as React.Ref<HTMLAnchorElement>}>{inside}</Link>
    : <button type="button" {...props} {...look} ref={mergedRef as React.Ref<HTMLButtonElement>}>{inside}</button>;
}

/** Small grey heading above a group of rows. */
export function MenuLabel({ children }: { children: React.ReactNode }) {
  return <div className="ui-row-label" role="presentation">{children}</div>;
}
export function MenuLine() {
  return <div className="ui-row-line" role="separator" />;
}
