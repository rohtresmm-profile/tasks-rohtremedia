"use client";

// Star button: starred boards show first in "Switch boards". In the board bar
// (`bar`) and on the board tiles of the home page.
import { useState, useTransition } from "react";
import { MorphIcon } from "@/components/ui/morph-icon";
import { IconButton } from "@/components/ui/core/icon-button";
import { toggleStar } from "@/app/(app)/b/nav-actions";
import { IconStar } from "@/components/icons";

export function BoardStar({ boardId, starred: initial, bar = false }: { boardId: string; starred: boolean; bar?: boolean }) {
  const [starred, setStarred] = useState(initial);
  const [pending, start] = useTransition();
  const label = starred ? "Unstar this board" : "Star this board";
  const flip = () => {
    if (pending) return;
    const next = !starred;
    setStarred(next);
    start(async () => {
      const r = await toggleStar(boardId, next);
      if (!r.ok) setStarred(!next);
    });
  };
  if (bar) {
    return (
      <IconButton size="md" label={label} aria-pressed={starred} selected={starred} onClick={flip}
        icon={<MorphIcon size={18} on={starred} off={<IconStar size={18} />} onIcon={<IconStar size={18} filled />} />} />
    );
  }
  return (
    <button type="button" className={`bar-btn bar-btn-icon bar-btn-x star-btn${starred ? " is-on" : ""}`} aria-pressed={starred} aria-label={label}
      disabled={pending} onClick={flip}>
      <MorphIcon on={starred} off={<IconStar size={16} />} onIcon={<IconStar size={16} filled />} />
      <span className="xb" aria-hidden="true">{starred ? "Starred" : "Star"}</span>
    </button>
  );
}
