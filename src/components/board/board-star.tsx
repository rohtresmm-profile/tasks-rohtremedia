"use client";

// Star button in the board bar: starred boards show first in "Switch boards".
import { useState, useTransition } from "react";
import { MorphIcon } from "@/components/ui/morph-icon";
import { toggleStar } from "@/app/(app)/b/nav-actions";
import { IconStar } from "@/components/icons";

export function BoardStar({ boardId, starred: initial }: { boardId: string; starred: boolean }) {
  const [starred, setStarred] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={`bar-btn bar-btn-icon bar-btn-x star-btn${starred ? " is-on" : ""}`}
      aria-pressed={starred}
      aria-label={starred ? "Unstar this board" : "Star this board"}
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
      <MorphIcon on={starred} off={<IconStar size={16} />} onIcon={<IconStar size={16} filled />} />
      <span className="xb" aria-hidden="true">{starred ? "Starred" : "Star"}</span>
    </button>
  );
}
