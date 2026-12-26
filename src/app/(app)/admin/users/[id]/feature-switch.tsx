"use client";

// Feature access switch (person page). Slides at once when pressed, then
// saves in the background; no button loader (2026-12-23).
import { useEffect, useState, useTransition } from "react";
import { setFeatureAccess } from "@/app/(app)/admin/actions";
import { Switch } from "@/components/ui/core/switch";

export function FeatureSwitch({ userId, feature, name, on, disabled }: {
  userId: string; feature: "ai" | "dub"; name: string; on: boolean; disabled?: boolean;
}) {
  const [value, setValue] = useState(on);
  const [, start] = useTransition();
  useEffect(() => setValue(on), [on]);
  return (
    <Switch label={name} showState checked={value} disabled={disabled} onChange={(next) => {
      setValue(next);
      start(async () => {
        const fd = new FormData();
        fd.set("user_id", userId);
        fd.set("feature", feature);
        fd.set("on", next ? "1" : "0");
        await setFeatureAccess(fd);
      });
    }} />
  );
}
