"use client";

// Small "Copy ID" button (admin Developers page, board and card menus).
import { useState } from "react";
import { MorphIcon } from "@/components/ui/morph-icon";
import { IconCheck, IconCopy } from "@/components/icons";

export function CopyId({ value, label = "Copy ID" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={`btn btn-light btn-sm copy-id${done ? " is-done" : ""}`} title={value} aria-label={`${label}: ${value}`}
      onClick={() => { void navigator.clipboard?.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}>
      <MorphIcon on={done} size={14} off={<IconCopy size={14} />} onIcon={<IconCheck size={14} />} /> {done ? "Copied" : label}
    </button>
  );
}
