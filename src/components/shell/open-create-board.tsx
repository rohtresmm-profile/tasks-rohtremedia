"use client";

// A button that opens the top bar's Create board panel (used on the boards page).
import { IconPlus } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { openCreateBoard } from "./events";

export function OpenCreateBoard({ className, children }: { className: string; children: React.ReactNode }) {
  return <button type="button" className={className} onClick={openCreateBoard}>{children}</button>;
}

/** The same as a red button, for the empty home page. */
export function CreateBoardButton() {
  return <Button kind="primary" icon={<IconPlus size={16} />} onClick={openCreateBoard}>Create board</Button>;
}
