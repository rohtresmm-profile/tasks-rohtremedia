"use client";

// "Delete for good?" for a card (managers and admins): a red trash icon and
// the question, a short note on what goes, then Cancel and Delete. Used on
// the board (trash on a card, quick edit) and in the card window's ⋯ menu.
import { useTransition } from "react";
import { deleteCardNow } from "@/app/(app)/b/menu-actions";
import { forgetCard } from "@/lib/recent-cards";
import { TrashLid } from "@/components/board/expiry";
import { Button } from "@/components/ui/core/button";
import { usePopup } from "@/components/ui/core/steps";

export function DeleteCardConfirm({ cardId, code, onDeleted, onCancel, onError }: {
  cardId: string; code: string; onDeleted: () => void; onError: (text: string) => void;
  /** Leave out inside the new popups: Cancel then closes the popup itself. */
  onCancel?: () => void;
}) {
  const [pending, start] = useTransition();
  const popup = usePopup();
  return (
    <div className="bd-ask" role="alertdialog" aria-label={`Delete ${code} for good?`}>
      <div className="bd-ask-head">
        <span className="bd-ask-icon" aria-hidden="true"><TrashLid size={18} /></span>
        <p className="bd-ask-title">Delete {code} for good?</p>
      </div>
      <p className="ui-help">
        Removes the card and everything on it (text, links, checklists, fields, comments, activity) and its files from storage.
        <b> This cannot be undone.</b> Use Archive to keep it restorable.
      </p>
      <div className="bd-ask-foot">
        <Button size="sm" onClick={onCancel ?? popup.close}>Cancel</Button>
        <Button size="sm" kind="danger" loading={pending} data-autofocus=""
          onClick={() => start(async () => {
            const r = await deleteCardNow(cardId);
            if (!r.ok) return onError(r.error);
            forgetCard(cardId);
            onDeleted();
          })}>
          Delete for good
        </Button>
      </div>
    </div>
  );
}
