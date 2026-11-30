"use client";

// The opened card (phase 3): title, move to another list, archive or restore,
// and the card's activity. The video sections (titles A/B/C, thumbnails,
// description, script, voice-over, Frame.io render, copyright check) are
// added to this panel in phase 4.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { moveCard, renameCard, setCardArchived } from "@/app/(app)/b/actions";
import { IconArchive, IconClose, IconMove } from "@/components/icons";

export type PanelCard = {
  id: string;
  code: string;
  title: string;
  listId: string;
  listName: string;
  archived: boolean;
  createdBy: string;
  createdAt: string;
};
export type PanelList = { id: string; name: string; kind: "normal" | "ready" | "done"; lastPosition: number };
export type PanelActivity = { id: number; who: string; text: string; when: string };

export function CardPanel({
  card, lists, activity, closeHref, canEdit, canManage,
}: {
  card: PanelCard;
  lists: PanelList[];
  activity: PanelActivity[];
  closeHref: string;
  canEdit: boolean;
  canManage: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [pending, start] = useTransition();
  const current = lists.find((l) => l.id === card.listId);

  // Esc closes the card, like Trello.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        router.push(closeHref, { scroll: false });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, closeHref]);

  function act(fn: () => Promise<{ ok: boolean; error?: string }>, okText: string, after?: () => void) {
    setError("");
    setSaved("");
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Something went wrong.");
      else {
        setSaved(okText);
        after?.();
        router.refresh();
      }
    });
  }

  const canMoveTo = (l: PanelList) =>
    l.id !== card.listId && (canManage || (l.kind !== "done" && current?.kind !== "done"));

  return (
    <div className="modal-wrap">
      <Link href={closeHref} className="modal-scrim" aria-label="Close card" scroll={false} />
      <article className="modal modal-sm" role="dialog" aria-modal="true" aria-labelledby="card-title">
        <Link href={closeHref} className="modal-close icon-btn" aria-label="Close card" scroll={false}><IconClose size={18} /></Link>

        <header className="modal-head">
          <span className="card-code">{card.code}</span>
          {canEdit && !card.archived ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const v = String(new FormData(e.currentTarget).get("title") ?? "").trim();
                if (v && v !== card.title) act(() => renameCard(card.id, v), "Title saved.");
              }}
            >
              <input id="card-title" name="title" className="title-input" defaultValue={card.title} maxLength={100} aria-label="Card title"
                onBlur={(e) => e.currentTarget.form?.requestSubmit()} />
            </form>
          ) : (
            <h2 id="card-title">{card.title}</h2>
          )}
          <p>in list <b>{card.listName}</b>{card.archived && <span className="status status-bad archived-pill">Archived</span>}</p>
        </header>

        {(error || saved) && <p className={error ? "field-error panel-msg" : "flash flash-ok panel-msg"} role={error ? "alert" : "status"}>{error || saved}</p>}

        <div className="modal-grid">
          <div className="modal-main">
            <section className="bay">
              <header className="bay-head"><h3>Video sections</h3></header>
              <p className="textbox muted-sm">
                Titles A/B/C, thumbnails, description, script, voice-over, the Frame.io render and the copyright check are added to every card in
                the next phase. For now a card holds its title (title A).
              </p>
            </section>

            <section className="bay">
              <header className="bay-head"><h3>Activity</h3></header>
              {activity.length === 0 ? (
                <p className="muted-sm">Nothing yet.</p>
              ) : (
                <ol className="activity activity-wide">
                  {activity.map((a) => (
                    <li key={a.id}><b>{a.who}</b> {a.text}<time>{a.when}</time></li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          <aside className="modal-side">
            {canEdit && !card.archived && (
              <>
                <p className="side-label">Move to</p>
                <select
                  className="side-select"
                  aria-label="Move to list"
                  value=""
                  disabled={pending}
                  onChange={(e) => {
                    const to = lists.find((l) => l.id === e.target.value);
                    if (to) act(() => moveCard(card.id, to.id, to.lastPosition + 1024), `Moved to ${to.name}.`);
                  }}
                >
                  <option value="" disabled>Pick a list…</option>
                  {lists.map((l) => (
                    <option key={l.id} value={l.id} disabled={!canMoveTo(l)}>
                      {l.name}{l.id === card.listId ? " (here)" : ""}{!canManage && (l.kind === "done") ? " (managers)" : ""}
                    </option>
                  ))}
                </select>
                <p className="side-label">Actions</p>
                <button type="button" className="side-action" disabled={pending}
                  onClick={() => act(() => setCardArchived(card.id, true), "Card archived.", () => router.push(closeHref, { scroll: false }))}>
                  <IconArchive size={16} /> Archive
                </button>
              </>
            )}
            {canEdit && card.archived && (
              <button type="button" className="side-action" disabled={pending} onClick={() => act(() => setCardArchived(card.id, false), "Card restored.")}>
                <IconMove size={16} /> Restore to the board
              </button>
            )}
            <p className="side-label">Created</p>
            <p className="muted-sm">{card.createdBy} · {card.createdAt}</p>
          </aside>
        </div>
      </article>
    </div>
  );
}
