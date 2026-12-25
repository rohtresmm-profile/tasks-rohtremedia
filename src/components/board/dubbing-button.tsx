// Dubbing button in the board bar, next to Power-Ups (2026-12-25). Opens the
// board's Dubbing page.
import Link from "next/link";
import { IconLanguage } from "@/components/icons";

export function DubbingButton({ code }: { code: string }) {
  return (
    <Link href={`/b/${code}/dubbing`} className="bar-btn bar-btn-icon bar-btn-x" aria-label="Dubbing" transitionTypes={["nav-forward"]}>
      <IconLanguage size={17} />
      <span className="xb" aria-hidden="true">Dubbing</span>
    </Link>
  );
}
