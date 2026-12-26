"use client";

// Admin > Boards: "Delete" on each board row. Deletes the board for good from
// Rohtrello and the database (lists, cards, labels, custom fields, members,
// comments, activity) and queues its stored files for removal from R2.
// The admin types the board code to confirm, as in the board menu.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteBoard } from "@/app/(app)/b/menu-actions";
import { IconTrash } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { Popover } from "@/components/ui/core/popover";

export function DeleteBoardButton({ boardId, code, name }: { boardId: string; code: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const ok = typed.trim().toUpperCase() === code;
  const show = (next: boolean) => { setOpen(next); if (next) { setTyped(""); setErr(""); } };
  return (
    <Popover title={`Delete ${name} (${code}) for good?`} size="lg" align="end" open={open} onOpenChange={show}
      trigger={<Button size="sm" risky icon={<IconTrash size={16} />} aria-label={`Delete ${name}`}>Delete</Button>}
      footer={
        <div className="ad-form-end">
          <Button size="md" onClick={() => show(false)}>Cancel</Button>
          <Button kind="danger" size="md" loading={pending} disabled={!ok} onClick={() => start(async () => {
            const r = await deleteBoard(boardId, typed);
            if (!r.ok) { setErr(r.error); return; }
            show(false);
            router.refresh();
          })}>Delete board for good</Button>
        </div>
      }>
      <p className="ui-help">
        Every list and card on it is deleted from the database, with their text, links, checklists, labels, custom fields,
        comments and activity, and their uploaded files from storage. Its members lose access. <b>This cannot be undone.</b>
      </p>
      <label className="ui-field">
        <span>Type <b>{code}</b> to confirm</span>
        <input className="ui-input" value={typed} data-autofocus="" autoComplete="off" spellCheck={false} aria-invalid={Boolean(err)}
          onChange={(e) => { setTyped(e.target.value); setErr(""); }} />
        {err && <small className="ui-error" role="alert">{err}</small>}
      </label>
    </Popover>
  );
}
