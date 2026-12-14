"use client";

// Settings > Notifications: the daily email digest switch and a test send (Phase 6).
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { sendTestDigest, setDigestEmail } from "./actions";

export function DigestToggle({ on, connected, canTest }: { on: boolean; connected: boolean; canTest: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(on);
  const [msg, setMsg] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [sending, startSend] = useTransition();
  return (
    <>
      <div className="st-row">
        <div className="st-row-text">
          <b>Daily email digest</b>
          <span>Every morning at 8:00 (India time), one email with your overdue cards, what is due in the next 24 hours, your checklist items and unread notifications. Managers also get cards the 15-day rule deletes within 3 days and cards finished yesterday. No email on days with nothing to report.</span>
          {!connected && <span className="st-muted">Email sending is not connected yet, so no digest goes out for now.</span>}
          {msg && <span className={msg.kind === "ok" ? "st-ok" : "st-err"}>{msg.text}</span>}
        </div>
        <label className="au-switch">
          <input type="checkbox" role="switch" checked={value} disabled={pending} onChange={(e) => {
            const next = e.target.checked;
            setValue(next);
            setMsg(null);
            start(async () => {
              const r = await setDigestEmail(next);
              if (!r.ok) { setValue(!next); setMsg({ kind: "bad", text: r.error }); return; }
              router.refresh();
            });
          }} />
          <span className="au-switch-track" aria-hidden="true"><i /></span>
          <span>{value ? "On" : "Off"}</span>
        </label>
      </div>
      {canTest && <div className="st-actions">
        <button type="button" className="btn btn-light btn-sm" disabled={sending || !connected} onClick={() => {
          setMsg(null);
          startSend(async () => {
            const r = await sendTestDigest();
            setMsg(r.ok ? { kind: "ok", text: r.text } : { kind: "bad", text: r.error });
          });
        }}>{sending ? "Sending..." : "Send me a test digest now"}</button>
      </div>}
    </>
  );
}
