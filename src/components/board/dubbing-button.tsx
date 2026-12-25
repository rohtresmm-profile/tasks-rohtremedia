"use client";

// Dubbing button in the board bar, next to Power-Ups (2026-12-25). Opens the
// board's Dubbing page.
import Link from "next/link";
import { IconLanguage } from "@/components/icons";
import { Tooltip } from "@/components/ui/core/tooltip";

export function DubbingButton({ code }: { code: string }) {
  return (
    <Tooltip label="Dubbing" isName>
      <Link href={`/b/${code}/dubbing`} className="ui-icon-btn" data-size="md" aria-label="Dubbing" transitionTypes={["nav-forward"]}>
        <IconLanguage size={18} />
      </Link>
    </Tooltip>
  );
}
