"use client";

// Star button: starred boards show first in "Switch boards". In the board bar
// (`bar`, a little larger) and on the board tiles of the home page.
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
  const px = bar ? 18 : 16;
  return (
    <IconButton size={bar ? "md" : "sm"} label={label} aria-pressed={starred} selected={starred} onClick={flip}
      icon={<MorphIcon size={px} on={starred} off={<IconStar size={px} />} onIcon={<IconStar size={px} filled />} />} />
  );
}
