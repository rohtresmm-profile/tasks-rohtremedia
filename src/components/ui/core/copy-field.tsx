"use client";

// Something to copy (a link, an ID): the text in a field and a button that
// shows a tick for two seconds once it is copied.
import { useEffect, useState } from "react";
import { IconCheck, IconCopy } from "@/components/icons";
import { IconButton } from "./icon-button";

export function CopyField({ label, hideLabel = false, value, help, onCopied }: {
  label: string;
  /** The label is only for screen readers. */
  hideLabel?: boolean;
  value: string;
  help?: React.ReactNode;
  /** Tells the screen how it went, to show a message. */
  onCopied?: (ok: boolean) => void;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); onCopied?.(true); } catch { onCopied?.(false); }
  };
  return (
    <div className="ui-field">
      {!hideLabel && <span>{label}</span>}
      <div className="ui-copy">
        <input className="ui-input" readOnly value={value} aria-label={label} onFocus={(e) => e.currentTarget.select()} />
        <IconButton size="md" outlined label="Copy" icon={copied ? <IconCheck size={18} /> : <IconCopy size={18} />} onClick={() => void copy()} />
      </div>
      {help && <small>{help}</small>}
    </div>
  );
}
