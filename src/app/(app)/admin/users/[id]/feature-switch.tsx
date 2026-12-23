"use client";

// Feature access switch (person page). Slides at once when pressed, then
// saves in the background; no button loader (2026-12-23).
import { useEffect, useState, useTransition } from "react";
import { setFeatureAccess } from "@/app/(app)/admin/actions";

export function FeatureSwitch({ userId, feature, name, on, disabled }: {
  userId: string; feature: "ai" | "dub"; name: string; on: boolean; disabled?: boolean;
}) {
  const [value, setValue] = useState(on);
  const [pending, start] = useTransition();
  useEffect(() => setValue(on), [on]);
  return (
    <button
      type="button"
      className={`fa-switch${value ? " is-on" : ""}`}
      data-no-loader
      aria-pressed={value}
      aria-busy={pending}
      aria-label={`${name}: ${value ? "on, switch off" : "off, switch on"}`}
      disabled={disabled}
      onClick={() => {
        const next = !value;
        setValue(next);
        start(async () => {
          const fd = new FormData();
          fd.set("user_id", userId);
          fd.set("feature", feature);
          fd.set("on", next ? "1" : "0");
          await setFeatureAccess(fd);
        });
      }}
    >
      <i aria-hidden="true" /><span>{value ? "On" : "Off"}</span>
    </button>
  );
}
