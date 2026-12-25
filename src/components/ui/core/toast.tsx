"use client";

// A short message at the bottom of the screen: "Card archived · Undo", or a
// problem. Pass the text while it should show and null when it should go; it
// fades in and out by itself. The screen decides how long it stays.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { IconAlert, IconCheck, IconClose } from "@/components/icons";
import { OverlayPortal, PANEL_OUT } from "./floating";
import { IconButton } from "./icon-button";

type Shown = { kind: "ok" | "bad"; text: string; action?: React.ReactNode };

export function Toast({ kind = "ok", text, action, onClose }: {
  kind?: "ok" | "bad";
  text: string | null;
  /** One small button, e.g. Undo. */
  action?: React.ReactNode;
  onClose: () => void;
}) {
  const last = useRef<Shown | null>(null);
  const [leaving, setLeaving] = useState<Shown | null>(null);
  const live = Boolean(text);
  useEffect(() => { if (text) last.current = { kind, text, action }; });
  useLayoutEffect(() => {
    if (live) { setLeaving(null); return; }
    if (!last.current) return;
    setLeaving(last.current);
    last.current = null;
    const t = window.setTimeout(() => setLeaving(null), PANEL_OUT);
    return () => window.clearTimeout(t);
  }, [live]);

  const shown: Shown | null = text ? { kind, text, action } : leaving;
  if (!shown) return null;
  return (
    <OverlayPortal>
      <div className="ui-toast" data-kind={shown.kind} data-leaving={!live || undefined} role={shown.kind === "bad" ? "alert" : "status"}>
        <span className="ui-toast-icon" aria-hidden="true">{shown.kind === "bad" ? <IconAlert size={16} /> : <IconCheck size={16} />}</span>
        <span className="ui-toast-text">{shown.text}</span>
        {shown.action}
        <IconButton label="Dismiss" tooltip={false} icon={<IconClose size={16} />} onClick={onClose} />
      </div>
    </OverlayPortal>
  );
}
