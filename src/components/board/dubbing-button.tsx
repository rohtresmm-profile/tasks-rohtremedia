"use client";

// Dubbing button in the board bar, next to Power-Ups. Opens Dubbing in a card
// over the board, on every board (owner, 2026-12-26). A link with ?dubbing=1
// (notifications, the old /b/CODE/dubbing address) opens it too.
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { DubbingCard, useDubbing, type DubLang } from "@/components/board/dubbing-card";
import { IconLanguage } from "@/components/icons";
import { Dialog } from "@/components/ui/core/dialog";
import { IconButton } from "@/components/ui/core/icon-button";

export function DubbingButton({ boardId, langs }: { boardId: string; langs: DubLang[] }) {
  const linked = useSearchParams().has("dubbing");
  const [opened, setOpened] = useState(false);
  const open = opened || linked;
  const dubbing = useDubbing(boardId, open);

  const close = () => {
    setOpened(false);
    if (!linked) return;
    const rest = new URLSearchParams(window.location.search);
    rest.delete("dubbing");
    window.history.replaceState(null, "", `${window.location.pathname}${rest.size ? `?${rest}` : ""}`);
  };

  return (
    <>
      <IconButton size="md" label="Dubbing" icon={<IconLanguage size={18} />} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpened(true)} />
      <Dialog open={open} onClose={close} size="lg" className="bd-dub-box" title="Dubbing"
        description="Dub a published English video into other languages with ElevenLabs. The dubbed audio is kept for 15 days: download it and add it in YouTube Studio under Languages.">
        <DubbingCard dubbing={dubbing} langs={langs} />
      </Dialog>
    </>
  );
}
