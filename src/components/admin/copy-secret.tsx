"use client";

// Copy button beside a temporary password or invite code in the admin secret box.
import { useState } from "react";
import { MorphIcon } from "@/components/ui/morph-icon";
import { IconCheck, IconCopy } from "@/components/icons";
import { Button } from "@/components/ui/core/button";

export function CopySecret({ value, what }: { value: string; what: string }) {
  const [state, setState] = useState<"idle" | "ok" | "bad">("idle");
  return (
    <Button size="md" aria-label={`Copy ${what}`} title={`Copy ${what}`}
      icon={<MorphIcon on={state === "ok"} size={16} off={<IconCopy size={16} />} onIcon={<IconCheck size={16} />} />}
      onClick={async () => {
        try { await navigator.clipboard.writeText(value); setState("ok"); }
        catch { setState("bad"); }
        setTimeout(() => setState("idle"), 1800);
      }}>
      {state === "ok" ? "Copied" : state === "bad" ? "Could not copy" : "Copy"}
    </Button>
  );
}
