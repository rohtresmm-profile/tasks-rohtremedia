"use client";

// Admin > Boards: "Delete" on each board row. Deletes the board for good from
// Rohtrello and the database (lists, cards, labels, custom fields, members,
// comments, activity) and queues its stored files for removal from R2.
// The admin types the board code to confirm, as in the board menu.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteBoard } from "@/app/(app)/b/menu-actions";
import { IconTrash } from "@/components/icons";
import { Popover } from "@/components/ui/popover";

export function DeleteBoardButton({ boardId, code, name }: { boardId: string; code: string; name: string }) {
  const router = useRouter();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [typed, setTyped] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const ok = typed.trim().toUpperCase() === code;
  const close = () => { setAnchor(null); setTyped(""); setErr(""); };
  return (
    <>
      <button type="button" className="btn btn-light btn-sm adm-del" aria-label={`Delete ${name}`} aria-haspopup="dialog"
        onClick={(e) => (anchor ? close() : setAnchor(e.currentTarget))}>
        <IconTrash size={15} /> Delete
      </button>
      {anchor && (
        <Popover anchor={anchor} title="Delete board" width={330} align="end" onClose={close}>
          <div className="dc-confirm">
            <p className="dc-confirm-title">Delete {name} ({code}) for good?</p>
            <p className="dc-confirm-note">
              Every list and card on it is deleted from the database, with their text, links, checklists, labels, custom fields,
              comments and activity, and their uploaded files from storage. Its members lose access. <b>This cannot be undone.</b>
            </p>
            <label className="lp-field"><span>Type <b>{code}</b> to confirm</span>
              <input className="pk-search" value={typed} autoFocus autoComplete="off" spellCheck={false}
                onChange={(e) => { setTyped(e.target.value); setErr(""); }} />
            </label>
            {err && <p className="field-msg">{err}</p>}
            <div className="dc-confirm-actions">
              <button type="button" className="btn btn-danger btn-sm" disabled={!ok || pending}
                onClick={() => start(async () => {
                  const r = await deleteBoard(boardId, typed);
                  if (!r.ok) { setErr(r.error); return; }
                  close();
                  router.refresh();
                })}>
                {pending ? "Deleting…" : "Delete board for good"}
              </button>
              <button type="button" className="btn btn-light btn-sm" onClick={close}>Cancel</button>
            </div>
          </div>
        </Popover>
      )}
    </>
  );
}
