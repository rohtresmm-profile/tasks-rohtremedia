"use client";

// Pill tabs, the look Rohtrello has today (PRODUCTION_UI.md 5.6): a grey bar
// with a white pill that glides to the picked tab. Two kinds:
//   items with `value` only     switch something on this page (onChange)
//   items with `href`           open another page or view
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";

export type TabItem = { value: string; label: string; icon?: React.ReactNode; count?: number; href?: string; disabled?: boolean };

export function Tabs({ items, value, onChange, label, size = "md", full = false, id, className }: {
  items: TabItem[];
  value: string;
  onChange?: (value: string) => void;
  /** Name for screen readers, e.g. "Notifications filter". */
  label: string;
  /** sm 32 (popups) · md 36 (pages) */
  size?: "sm" | "md";
  /** Equal tabs across the whole width (drawers, popups). */
  full?: boolean;
  /** Connects the tabs to their <TabPanel tabs={id}>. */
  id?: string;
  className?: string;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const links = items.some((t) => t.href);
  // A link tab moves the pill at once, before the next page has loaded.
  const [ahead, setAhead] = useState<{ from: string; to: string } | null>(null);
  const shown = links && ahead?.from === value ? ahead.to : value;

  const place = useCallback((glide: boolean) => {
    const el = pill.current;
    const on = bar.current?.querySelector<HTMLElement>(":scope > [data-on]");
    if (!el || !bar.current) return;
    if (!on) { delete bar.current.dataset.ready; return; }
    if (!glide) el.style.transition = "none";
    el.style.width = `${on.offsetWidth}px`;
    el.style.transform = `translateX(${on.offsetLeft}px)`;
    if (!glide) { void el.offsetWidth; el.style.transition = ""; }
    bar.current.dataset.ready = "";
  }, []);

  const placed = useRef(false);
  useLayoutEffect(() => { place(placed.current); placed.current = true; }, [place, shown, items]);
  useLayoutEffect(() => {
    if (!bar.current) return;
    let width = bar.current.offsetWidth;
    const watch = new ResizeObserver(([e]) => {
      const now = (e.target as HTMLElement).offsetWidth;
      if (now !== width) { width = now; place(false); }
    });
    watch.observe(bar.current);
    return () => watch.disconnect();
  }, [place]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (links || !["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const open = items.filter((t) => !t.disabled);
    const i = open.findIndex((t) => t.value === value);
    const n = e.key === "Home" ? 0 : e.key === "End" ? open.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + open.length) % open.length;
    const next = open[n];
    if (!next) return;
    onChange?.(next.value);
    bar.current?.querySelector<HTMLElement>(`:scope > [data-tab="${CSS.escape(next.value)}"]`)?.focus();
  }

  return (
    <div ref={bar} className={`ui-tabs${className ? ` ${className}` : ""}`} data-size={size} data-full={full || undefined}
      role={links ? "navigation" : "tablist"} aria-label={label} onKeyDown={onKeyDown}>
      <span ref={pill} className="ui-tabs-pill" aria-hidden="true" />
      {items.map((t) => {
        const on = t.value === shown;
        const inside = <>{t.icon}<span>{t.label}</span>{t.count !== undefined && <span className="ui-tab-count">{t.count}</span>}</>;
        return t.href ? (
          <Link key={t.value} href={t.href} scroll={false} className="ui-tab" data-tab={t.value} data-on={on || undefined} aria-current={t.value === value ? "page" : undefined}
            onClick={(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) setAhead({ from: value, to: t.value }); }}>{inside}</Link>
        ) : (
          <button key={t.value} type="button" role="tab" className="ui-tab" data-tab={t.value} data-on={on || undefined} disabled={t.disabled}
            id={id ? `${id}-tab-${t.value}` : undefined} aria-controls={id && on ? `${id}-panel-${t.value}` : undefined}
            aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onChange?.(t.value)}>{inside}</button>
        );
      })}
    </div>
  );
}

/** The content of one tab: <TabPanel tabs="files" value={tab}>. */
export function TabPanel({ tabs, value, className, children }: { tabs: string; value: string; className?: string; children: React.ReactNode }) {
  return <div role="tabpanel" id={`${tabs}-panel-${value}`} aria-labelledby={`${tabs}-tab-${value}`} className={className}>{children}</div>;
}
