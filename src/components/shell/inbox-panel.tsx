"use client";

// Personal Inbox (phase 4.5D), on the left of the board like Trello's:
// jot down ideas fast, then move each one to a board when it is ready.
// Only you can see your inbox (row-level security on inbox_items).
// Opened and closed with the dock's Inbox button; remembered in this browser.
import { useRouter } from "next/navigation";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { loadTargets, type MoveTarget } from "@/app/(app)/b/card-actions";
import { addInbox, deleteInbox, listInbox, moveInboxToList, setInboxArchived, type InboxItem } from "@/app/(app)/b/inbox-actions";
import { IconArchive, IconAudio, IconBulb, IconClose, IconFilm, IconInbox, IconLink, IconLock, IconMove, IconScript, IconTrash } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { IconButton } from "@/components/ui/core/icon-button";
import { Popover } from "@/components/ui/core/popover";
import { Select } from "@/components/ui/core/select";
import { usePopup } from "@/components/ui/core/steps";
import { fmtAgo } from "@/lib/format";
import { INBOX_STATE, TOGGLE_INBOX } from "./events";

type Sort = "new" | "old" | "az";
const OPEN_KEY = "rt-inbox";
const SORT_KEY = "rt-inbox-sort";

export function InboxPanel() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [archived, setArchived] = useState(false);
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [sort, setSort] = useState<Sort>("new");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  // Open state: changed by the dock or the close button. Telling the dock and
  // saving the choice happen in an effect after the change, never during a
  // state update (React forbids updating another component while rendering).
  const [closing, setClosing] = useState(false);
  const openRef = useRef(false);   // the dock toggles from an event listener, so it reads the current state here
  useEffect(() => { openRef.current = open && !closing; }, [open, closing]);
  const setOpenSaved = useCallback((v: boolean) => {
    if (v) { setClosing(false); setOpen(true); return; }
    setClosing(true);   // slide out to the left, then unmount
    setTimeout(() => { setOpen(false); setClosing(false); }, 220);
  }, []);
  const loaded = useRef(false);
  useEffect(() => {
    if (!loaded.current) return;
    window.dispatchEvent(new CustomEvent(INBOX_STATE, { detail: open }));
    try { localStorage.setItem(OPEN_KEY, open ? "1" : "0"); } catch {}
  }, [open]);

  useEffect(() => {
    try {
      if (localStorage.getItem(OPEN_KEY) === "1") setOpen(true);
      const s = localStorage.getItem(SORT_KEY);
      if (s === "old" || s === "az" || s === "new") setSort(s);
    } catch {}
    loaded.current = true;
    let wasOpen = false;
    try { wasOpen = localStorage.getItem(OPEN_KEY) === "1"; } catch {}
    window.dispatchEvent(new CustomEvent(INBOX_STATE, { detail: wasOpen }));
    const onToggle = () => setOpenSaved(!openRef.current);
    window.addEventListener(TOGGLE_INBOX, onToggle);
    return () => window.removeEventListener(TOGGLE_INBOX, onToggle);
  }, []);

  const reload = useCallback(() => { void listInbox(archived).then(setItems); }, [archived]);
  useEffect(() => { if (open) reload(); }, [open, reload]);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  const sorted = useMemo(() => {
    const list = [...(items ?? [])];
    if (sort === "old") list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    else if (sort === "az") list.sort((a, b) => a.title.localeCompare(b.title));
    return list;
  }, [items, sort]);

  if (!open) return null;

  function add() {
    const v = input.current?.value.trim() ?? "";
    if (!v) return;
    start(async () => {
      const r = await addInbox(v);
      if (!r.ok) return setMsg({ ok: false, text: r.error });
      if (input.current) input.current.value = "";
      setItems((all) => [r.item, ...(all ?? [])]);
    });
  }

  const run = (fn: () => Promise<{ ok: boolean }>, text: string) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text } : { ok: false, text: "That did not work. Try again." });
      reload();
    });

  return (
    <aside className={`inbox sh-inbox${closing ? " is-closing" : ""}`} aria-label="Your inbox">
      <header className="sh-in-head">
        <IconInbox size={18} />
        <h2>{archived ? "Archived inbox" : "Inbox"}</h2>
        <Select ariaLabel="Sort the inbox" size="sm" value={sort}
          options={[{ value: "new", label: "Newest first" }, { value: "old", label: "Oldest first" }, { value: "az", label: "A to Z" }]}
          onChange={(v) => { setSort(v as Sort); try { localStorage.setItem(SORT_KEY, v); } catch {} }} />
        <IconButton label="Close the inbox" icon={<IconClose size={16} />} onClick={() => setOpenSaved(false)} />
      </header>

      {!archived && (
        <div className="sh-in-add">
          <input ref={input} className="ui-input" maxLength={200} placeholder="Add a card" aria-label="Add to your inbox"
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} disabled={pending} />
        </div>
      )}
      {msg && <p className="sh-in-msg" data-ok={msg.ok || undefined} role="status">{msg.text}</p>}

      <div className="sh-in-body">
        {items === null ? <SkeletonRows rows={3} lines={1} label="Loading your inbox" /> : sorted.length === 0 ? (
          archived ? <p className="sh-none">No archived items.</p> : (
            <div className="sh-in-intro">
              {/* floating ideas: video, script, voice-over, link, idea */}
              <div className="inbox-art" aria-hidden="true">
                <span className="ia ia-1"><IconFilm size={22} /></span>
                <span className="ia ia-2"><IconBulb size={22} /></span>
                <span className="ia ia-3"><IconScript size={20} /></span>
                <span className="ia ia-4"><IconAudio size={18} /></span>
                <span className="ia ia-5"><IconLink size={18} /></span>
              </div>
              <h3>Catch every idea</h3>
              <p>Type a video idea, a reminder or a link and press Enter. Move it to a board when it is ready.</p>
            </div>
          )
        ) : (
          <ul className="sh-in-list">
            {sorted.map((it) => (
              <li key={it.id}>
                <p>{it.title}</p>
                <small>{fmtAgo(it.createdAt)}</small>
                <div className="sh-in-actions">
                  {!archived && (
                    <Popover title="Move to board" size="sm" trigger={<Button kind="quiet" size="sm" icon={<IconMove size={16} />}>Move to board</Button>}>
                      <InboxMove onPick={async (listId) => {
                        const r = await moveInboxToList(it.id, listId);
                        if (!r.ok) return r.error;
                        setMsg({ ok: true, text: `Added as ${r.code}-${String(r.number).padStart(3, "0")}.` });
                        reload();
                        router.refresh();
                        return null;
                      }} />
                    </Popover>
                  )}
                  <Button kind="quiet" size="sm" disabled={pending} icon={<IconArchive size={16} />}
                    onClick={() => run(() => setInboxArchived(it.id, !archived), archived ? "Back in your inbox." : "Archived.")}>
                    {archived ? "Restore" : "Archive"}
                  </Button>
                  {confirmDel === it.id ? (
                    <Button kind="danger" size="sm" disabled={pending} onClick={() => { setConfirmDel(null); run(() => deleteInbox(it.id), "Deleted for good."); }}>Delete for good</Button>
                  ) : (
                    <Button kind="quiet" size="sm" disabled={pending} icon={<IconTrash size={16} />} onClick={() => setConfirmDel(it.id)}>Delete</Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <footer className="sh-in-foot">
        <Button kind="quiet" size="sm" onClick={() => { setArchived(!archived); setItems(null); }}>{archived ? "Back to the inbox" : "View archived items"}</Button>
        <p><IconLock size={16} /> Your inbox is only visible to you</p>
      </footer>
    </aside>
  );
}

/** Pick a board and a list. `onPick` gives back what went wrong, or null when the card was added. */
function InboxMove({ onPick }: { onPick: (listId: string) => Promise<string | null> }) {
  const popup = usePopup();
  const [targets, setTargets] = useState<MoveTarget[] | null>(null);
  const [boardId, setBoardId] = useState("");
  const [listId, setListId] = useState("");
  const [err, setErr] = useState("");
  const [busy, start] = useTransition();
  useEffect(() => { void loadTargets().then((t) => { setTargets(t); if (t[0]) setBoardId(t[0].id); }); }, []);
  if (!targets) return <SkeletonRows rows={2} lines={1} label="Loading boards" />;
  const board = targets.find((t) => t.id === boardId);
  return (
    <>
      <div className="ui-field"><span>Board</span>
        <Select ariaLabel="Board" value={boardId} options={targets.map((t) => ({ value: t.id, label: t.name, hint: t.code }))} onChange={(v) => { setBoardId(v); setListId(""); }} />
      </div>
      <div className="ui-field"><span>List</span>
        <Select ariaLabel="List" value={listId} placeholder="Pick a list…" onChange={setListId}
          options={(board?.lists ?? []).map((l) => ({ value: l.id, label: l.name, disabled: l.kind !== "normal", hint: l.kind !== "normal" ? "Cards start in a normal list" : undefined }))} />
      </div>
      {err && <p className="ui-error" role="alert">{err}</p>}
      <Button kind="primary" full disabled={!listId} loading={busy} onClick={() => start(async () => {
        const problem = await onPick(listId);
        if (problem) setErr(problem); else popup.close();
      })}>Add to board</Button>
    </>
  );
}
