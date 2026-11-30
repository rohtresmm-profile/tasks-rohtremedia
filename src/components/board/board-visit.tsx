"use client";

// Records that this board was opened, for the "Recent" row in Switch boards.
// Runs once in the browser (not during link prefetching).
import { useEffect } from "react";
import { recordVisit } from "@/app/(app)/b/nav-actions";

export function BoardVisit({ boardId }: { boardId: string }) {
  useEffect(() => {
    void recordVisit(boardId);
  }, [boardId]);
  return null;
}
