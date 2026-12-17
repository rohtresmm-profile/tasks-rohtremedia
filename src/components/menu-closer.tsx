"use client";

// The account menu in the top bar is a plain <details> element, which only
// closes when its own button is pressed again. This closes it the way people
// expect (owner's report, 2026-12-17): a click or tap anywhere outside it,
// the Escape key, choosing one of its links, or moving to another page.
import { useEffect } from "react";
import { usePathname } from "next/navigation";

const SELECTOR = "details.menu[open]";

export function MenuCloser() {
  const path = usePathname();

  // a new page closes it
  useEffect(() => {
    document.querySelectorAll<HTMLDetailsElement>(SELECTOR).forEach((d) => { d.open = false; });
  }, [path]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      document.querySelectorAll<HTMLDetailsElement>(SELECTOR).forEach((d) => {
        if (!t || !d.contains(t)) d.open = false;
      });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      document.querySelectorAll<HTMLDetailsElement>(SELECTOR).forEach((d) => {
        d.open = false;
        d.querySelector("summary")?.focus();
      });
    };
    // a link inside the menu (e.g. Settings) closes it as it is followed
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.(`${SELECTOR} a`);
      if (a) (a.closest("details") as HTMLDetailsElement).open = false;
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, []);

  return null;
}
