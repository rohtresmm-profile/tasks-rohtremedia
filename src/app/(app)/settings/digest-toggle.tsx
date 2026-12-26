"use client";

// Settings > Notifications: the daily email digest switch and a test send (Phase 6).
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useMessage } from "@/components/board/use-message";
import { Button } from "@/components/ui/core/button";
import { Setting } from "@/components/ui/core/setting";
import { Switch } from "@/components/ui/core/switch";
import { sendTestDigest, setDigestEmail } from "./actions";

export function DigestToggle({ on, connected, canTest }: { on: boolean; connected: boolean; canTest: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(on);
  const [say, message] = useMessage();
  const [pending, start] = useTransition();
  const [sending, startSend] = useTransition();
  return (
    <>
      <Setting title="Daily email digest" text={<>
        Every morning at 8:00 (India time), one email with your overdue cards, what is due in the next 24 hours, your checklist items and unread notifications. Managers also get cards the 15-day rule deletes within 3 days and cards finished yesterday. No email on days with nothing to report.
        {!connected && " Email sending is not connected yet, so no digest goes out for now."}
      </>}>
        <Switch label="Daily email digest" showState checked={value} disabled={pending} onChange={(next) => {
          setValue(next);
          start(async () => {
            const r = await setDigestEmail(next);
            if (!r.ok) { setValue(!next); say(false, r.error); return; }
            router.refresh();
          });
        }} />
      </Setting>
      {canTest && (
        <Setting title="Try it" text="Sends today's digest to your own email address.">
          <Button size="sm" loading={sending} disabled={!connected} onClick={() => startSend(async () => {
            const r = await sendTestDigest();
            say(r.ok, r.ok ? r.text : r.error);
          })}>Send me a test digest now</Button>
        </Setting>
      )}
      {message}
    </>
  );
}
