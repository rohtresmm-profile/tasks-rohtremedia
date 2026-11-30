"use client";

// Star button in the board bar: starred boards show first in "Switch boards".
import { useState, useTransition } from "react";
import { toggleStar } from "@/app/(app)/b/nav-actions";
import { IconStar } from "@/components/icons";

export function BoardStar({ boardId, starred: initial }: { boardId: string; starred: boolean }) {
  const [starred, setStarred] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={`bar-btn bar-btn-icon star-btn${starred ? " is-on" : ""}`}
      aria-pressed={starred}
      aria-label={starred ? "Unstar this board" : "Star this board"}
      title={starred ? "Unstar this board" : "Star this board"}
      disabled={pending}
      onClick={() => {
        const next = !starred;
        setStarred(next);
        start(async () => {
          const r = await toggleStar(boardId, next);
          if (!r.ok) setStarred(!next);
        });
      }}
    >
      <IconStar size={16} filled={starred} />
    </button>
  );
}
