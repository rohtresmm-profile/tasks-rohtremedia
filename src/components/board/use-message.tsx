"use client";

// "Saved." / "Could not copy." at the bottom of the screen for a few seconds.
//   const [say, message] = useMessage();   say(true, "Saved.");   {message}
import { useCallback, useEffect, useState } from "react";
import { Toast } from "@/components/ui/core/toast";

export type Say = (ok: boolean, text: string) => void;

export function useMessage(): [Say, React.ReactNode] {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = window.setTimeout(() => setMsg(null), msg.ok ? 3500 : 6000);
    return () => window.clearTimeout(t);
  }, [msg]);
  const say = useCallback<Say>((ok, text) => setMsg({ ok, text }), []);
  return [say, <Toast key="message" kind={msg?.ok === false ? "bad" : "ok"} text={msg?.text ?? null} onClose={() => setMsg(null)} />];
}
