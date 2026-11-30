"use client";

// Smooth page changes inside the app frame. React's <ViewTransition>
// (React 19.3, used as the Next.js 16 view-transitions guide describes) runs
// on every navigation: the old page fades out and the new one fades and lifts
// in, while the top bar and sidebar stay still. Keyed by the path, so opening
// a card (?card=) does not count as a page change; the card has its own
// animation. Browsers without view transitions simply switch instantly.
import { usePathname } from "next/navigation";
import { ViewTransition } from "react";

export function PageTransition({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <ViewTransition key={path} name="page" share="page-swap" enter="page-swap" default="none">
      {children}
    </ViewTransition>
  );
}
