"use client";

// Small "Copy ID" button (admin Developers page).
import { useState } from "react";
import { MorphIcon } from "@/components/ui/morph-icon";
import { IconCheck, IconCopy } from "@/components/icons";
import { Button } from "@/components/ui/core/button";

export function CopyId({ value, label = "Copy ID" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button size="sm" title={value} aria-label={`${label}: ${value}`}
      icon={<MorphIcon on={done} size={16} off={<IconCopy size={16} />} onIcon={<IconCheck size={16} />} />}
      onClick={() => { void navigator.clipboard?.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}>
      {done ? "Copied" : label}
    </Button>
  );
}
