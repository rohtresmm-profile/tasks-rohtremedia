"use client";

// Power-Ups button in the board bar, next to the bell (2026-12-23). Opens the
// board menu straight on its Power-Ups page.
import { IconPlug } from "@/components/icons";
import { IconButton } from "@/components/ui/core/icon-button";

export function PowerupsButton() {
  return (
    <IconButton size="md" label="Power-Ups" icon={<IconPlug size={18} />} aria-haspopup="dialog"
      onClick={() => window.dispatchEvent(new Event("rt:open-powerups"))} />
  );
}
