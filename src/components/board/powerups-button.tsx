"use client";

// Power-Ups button in the board bar, next to the bell (2026-12-23). Opens the
// board menu straight on its Power-Ups page.
import { IconPlug } from "@/components/icons";

export function PowerupsButton() {
  return (
    <button type="button" className="bar-btn bar-btn-icon" aria-label="Power-Ups" title="Power-Ups" aria-haspopup="dialog"
      onClick={() => window.dispatchEvent(new Event("rt:open-powerups"))}>
      <IconPlug size={17} />
    </button>
  );
}
