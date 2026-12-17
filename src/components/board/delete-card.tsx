"use client";

// "Delete for good?" for a card (managers and admins): a red trash icon and
// the question, a short note on what goes, then Cancel and Delete. Used in
// the board's quick edit and in the card window's ⋯ menu.
import { useTransition } from "react";
import { deleteCardNow } from "@/app/(app)/b/menu-actions";
import { forgetCard } from "@/lib/recent-cards";
import { TrashLid } from "@/components/board/expiry";

export function DeleteCardConfirm({ cardId, code, onDeleted, onCancel, onError }: {
  cardId: string; code: string; onDeleted: () => void; onCancel: () => void; onError: (text: string) => void;
}) {
  const [pending, start] = useTransition();
  return (
    <div className="dc-confirm" role="alertdialog" aria-label={`Delete ${code} for good?`}>
      <div className="dc-confirm-head">
        <span className="dc-confirm-icon" aria-hidden="true"><TrashLid size={18} /></span>
        <p className="dc-confirm-title">Delete {code} for good?</p>
      </div>
      <p className="dc-confirm-note">
        Removes the card and everything on it (text, links, checklists, fields, comments, activity) and its files from storage.
        <b> This cannot be undone.</b> Use Archive to keep it restorable.
      </p>
      <div className="dc-confirm-actions">
        <button type="button" className="btn btn-light btn-sm" onClick={onCancel}>Cancel</button>
        <button type="button" className="btn btn-danger btn-sm" disabled={pending} autoFocus
          onClick={() => start(async () => {
            const r = await deleteCardNow(cardId);
            if (!r.ok) return onError(r.error);
            forgetCard(cardId);
            onDeleted();
          })}>
          {pending ? "Deleting…" : "Delete for good"}
        </button>
      </div>
    </div>
  );
}
