"use client";

// A button that opens the top bar's Create board panel (used on the boards page).
import { openCreateBoard } from "./events";

export function OpenCreateBoard({ className, children }: { className: string; children: React.ReactNode }) {
  return <button type="button" className={className} onClick={() => { window.scrollTo({ top: 0, behavior: "smooth" }); openCreateBoard(); }}>{children}</button>;
}
