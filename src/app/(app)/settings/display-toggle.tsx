"use client";

// Settings > Display: colourblind friendly label patterns (saved on your profile).
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setLabelPatterns } from "@/app/(app)/b/label-actions";
import { useMessage } from "@/components/board/use-message";
import { Setting } from "@/components/ui/core/setting";
import { Switch } from "@/components/ui/core/switch";

export function PatternsToggle({ on }: { on: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(on);
  const [say, message] = useMessage();
  const [pending, start] = useTransition();
  return (
    <>
      <Setting title="Colourblind friendly labels" text="Adds a pattern to each label colour so labels can be told apart without colour.">
        <Switch label="Colourblind friendly labels" showState checked={value} disabled={pending} onChange={(next) => {
          setValue(next);
          start(async () => {
            const r = await setLabelPatterns(next);
            if (!r.ok) { setValue(!next); say(false, r.error); return; }
            router.refresh();
          });
        }} />
      </Setting>
      {message}
    </>
  );
}
