"use client";

// The main links of the left sidebar. A red highlight glides to the page you
// open, like the one in the bottom dock (owner, 2026-12-26): it moves as soon as
// you click, before the page has loaded. On pages that are not in the list
// (Settings, Search) it fades out.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export type SideItem = { href: string; label: string; icon: React.ReactNode; exact?: boolean; onlyPhone?: boolean };

export function SideNav({ items, label }: { items: SideItem[]; label: string }) {
  const path = usePathname();
  const [tapped, setTapped] = useState<{ from: string; to: string } | null>(null);
  const isOn = (i: SideItem) => path === i.href || (!i.exact && path.startsWith(`${i.href}/`));
  const active = items.find(isOn)?.href ?? null;
  const shown = tapped?.from === path ? tapped.to : active;

  const nav = useRef<HTMLElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const place = useCallback((glide: boolean) => {
    const bar = nav.current, el = thumb.current;
    if (!bar || !el) return;
    const on = bar.querySelector<HTMLElement>(":scope > [data-on]");
    if (!on?.offsetHeight) { el.style.opacity = "0"; return; }
    // coming back from a page without a highlight: appear in place, do not fly in
    const jump = !glide || el.style.opacity === "0";
    if (jump) el.style.transition = "none";
    el.style.height = `${on.offsetHeight}px`;
    el.style.transform = `translateY(${on.offsetTop}px)`;
    // very first time: the link is already red, so the highlight takes over without a fade
    if (bar.dataset.ready === undefined) el.style.opacity = "1";
    if (jump) { void el.offsetHeight; el.style.transition = ""; }
    el.style.opacity = "1";
    bar.dataset.ready = "";
  }, []);
  const placed = useRef(false);
  useLayoutEffect(() => { place(placed.current); placed.current = true; }, [place, shown, items.length]);
  useEffect(() => {
    if (!nav.current) return;
    const watch = new ResizeObserver(() => place(false)); // sidebar opened, text size changed
    watch.observe(nav.current);
    return () => watch.disconnect();
  }, [place]);

  return (
    <nav ref={nav} className="sh-nav sh-nav-main" aria-label={label}>
      <span ref={thumb} className="sh-nav-thumb" aria-hidden="true" />
      {items.map((i) => (
        <Link key={i.href} href={i.href} className={`sh-link${i.onlyPhone ? " only-phone" : ""}`} data-on={shown === i.href || undefined} aria-current={active === i.href ? "page" : undefined}
          onClick={(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) setTapped({ from: path, to: i.href }); }}>
          {i.icon} {i.label}
        </Link>
      ))}
    </nav>
  );
}
