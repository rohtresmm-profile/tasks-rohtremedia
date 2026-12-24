"use client";

// Smooth page changes inside the app frame. React's <ViewTransition>
// (React 19.3, used as the Next.js 16 view-transitions guide describes) runs
// on every navigation: the old page fades out and the new one fades and lifts
// in, while the top bar and sidebar stay still. Keyed by the path, so opening
// a card (?card=) does not count as a page change; the card has its own
// animation. Browsers without view transitions simply switch instantly.
import { usePathname } from "next/navigation";
import { ViewTransition } from "react";

// Background tabs: Chrome aborts a view transition while the tab is hidden
// (e.g. a live board refresh while you are on another tab) with
// "Transition was aborted because of invalid state. Document hidden".
// React ignores that error only when the text matches exactly, and newer
// Chrome adds ". Document hidden", so the dev overlay showed it as an issue.
// Here: when the tab is hidden, skip the animation (React then applies the
// change instantly), and if the tab is hidden mid-animation, pass the
// error on in the exact wording React already ignores.
// Our own narrow view of document (not the DOM type), so the wrapper below can
// return the patched transition object without fighting the built-in typing.
type VTDoc = { visibilityState: DocumentVisibilityState; startViewTransition?: (arg: unknown) => { ready: Promise<void> }; __rtVtGuard?: boolean };
if (typeof document !== "undefined") {
  const doc = document as unknown as VTDoc;
  const original = doc.startViewTransition;
  if (original && !doc.__rtVtGuard) {
    doc.__rtVtGuard = true;
    doc.startViewTransition = function (arg: unknown) {
      if (doc.visibilityState === "hidden") throw new DOMException("Document hidden", "InvalidStateError");
      const t = original.call(doc, arg);
      const ready = t.ready.catch((e: unknown) => {
        const err = e as { name?: string; message?: string } | null;
        if (err?.name === "InvalidStateError" && /hidden|invalid state/i.test(err.message ?? "")) {
          throw new DOMException("Transition was aborted because of invalid state", "InvalidStateError");
        }
        throw e;
      });
      return new Proxy(t, {
        get(target, key) {
          if (key === "ready") return ready;
          const v = Reflect.get(target, key);
          return typeof v === "function" ? v.bind(target) : v;
        },
      });
    };
  }
}

// 09 Slide direction (2026-12-24): links tagged "nav-forward" (next tab,
// opening a detail page) slide the new page in from the right; "nav-back"
// (previous tab, back links) from the left. Untagged changes keep the fade.
const DIR = { "nav-forward": "nav-forward", "nav-back": "nav-back" } as const;

export function PageTransition({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <ViewTransition key={path} name="page" share="page-swap"
      enter={{ ...DIR, default: "page-swap" }} exit={{ ...DIR, default: "none" }} default="none">
      {children}
    </ViewTransition>
  );
}

/** Same slide for changes inside one page (settings tabs, planner months): keyed by what changed. */
export function SlideSwap({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <ViewTransition key={k} enter={{ ...DIR, default: "none" }} exit={{ ...DIR, default: "none" }} default="none">
      <div className="slide-swap">{children}</div>
    </ViewTransition>
  );
}

/** "nav-forward" when going to a later item of a row, else "nav-back". */
export const dirTo = (from: number, to: number): ["nav-forward" | "nav-back"] => [to >= from ? "nav-forward" : "nav-back"];
