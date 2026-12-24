"use client";

// Copy button beside a temporary password or invite code in the admin secret box.
import { useState } from "react";
import { MorphIcon } from "@/components/ui/morph-icon";
import { IconCheck, IconCopy } from "@/components/icons";

export function CopySecret({ value, what }: { value: string; what: string }) {
  const [state, setState] = useState<"idle" | "ok" | "bad">("idle");
  return (
    <button type="button" className={`btn btn-light btn-sm secret-copy${state === "ok" ? " is-done" : ""}`}
      aria-label={`Copy ${what}`} title={`Copy ${what}`}
      onClick={async () => {
        try { await navigator.clipboard.writeText(value); setState("ok"); }
        catch { setState("bad"); }
        setTimeout(() => setState("idle"), 1800);
      }}>
      <MorphIcon on={state === "ok"} size={15} off={<IconCopy size={15} />} onIcon={<IconCheck size={15} />} />
      {state === "ok" ? "Copied" : state === "bad" ? "Could not copy" : "Copy"}
    </button>
  );
}
