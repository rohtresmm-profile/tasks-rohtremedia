"use client";

// The buttons made in Automation (Card buttons, Board buttons).
// - BoardButtons: in the board bar; a press runs the actions on the cards of
//   the button's list and/or creates a card.
// - CardButtons: in the open card, under Buttons; a press runs the actions on
//   that card.
// Both show the outcome for a moment; the board refreshes live.
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { pressBoardButton, pressCardButton } from "@/app/(app)/b/automation-actions";
import { IconBolt } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { Toast } from "@/components/ui/core/toast";

export type AutoButton = { id: string; name: string };

function useOutcome() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3200);
    return () => clearTimeout(t);
  }, [msg]);
  return [msg, setMsg] as const;
}

export function BoardButtons({ buttons, canEdit }: { buttons: AutoButton[]; canEdit: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useOutcome();
  const [, start] = useTransition();
  if (!buttons.length) return null;
  return (
    <span className="bd-runs">
      {buttons.map((b) => (
        <Button key={b.id} size="md" className="bd-run" icon={<IconBolt size={16} />} loading={busy === b.id} disabled={!canEdit || busy !== null}
          title={canEdit ? `Run: ${b.name}` : "Only editors and managers can press board buttons"}
          onClick={() => {
            setBusy(b.id);
            start(async () => {
              const r = await pressBoardButton(b.id);
              setBusy(null);
              setMsg(r.ok ? { ok: true, text: `${b.name}: done${r.n ? ` (${r.n} card${r.n === 1 ? "" : "s"})` : ""}.` } : { ok: false, text: `${b.name}: ${r.error}` });
              router.refresh();
            });
          }}>
          {b.name}
        </Button>
      ))}
      <Toast kind={msg?.ok === false ? "bad" : "ok"} text={msg?.text ?? null} onClose={() => setMsg(null)} />
    </span>
  );
}

export function CardButtons({ buttons, cardId, canEdit }: { buttons: AutoButton[]; cardId: string; canEdit: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useOutcome();
  const [, start] = useTransition();
  if (!buttons.length || !canEdit) return null;
  return (
    <div className="ab-card">
      <p className="side-label">Buttons</p>
      <div className="ab-card-list">
        {buttons.map((b) => (
          <button key={b.id} type="button" className={`side-action ab-card-btn${busy === b.id ? " is-busy" : ""}`} disabled={busy !== null}
            onClick={() => {
              setBusy(b.id);
              start(async () => {
                const r = await pressCardButton(b.id, cardId);
                setBusy(null);
                setMsg(r.ok ? { ok: true, text: `${b.name}: done.` } : { ok: false, text: r.error });
                router.refresh();
              });
            }}>
            <IconBolt size={15} /> {b.name}
          </button>
        ))}
      </div>
      {msg && <p className={`ab-note${msg.ok ? "" : " is-bad"}`} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
    </div>
  );
}
