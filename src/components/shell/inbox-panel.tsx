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
import { Select } from "@/components/ui/select";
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
  const [moving, setMoving] = useState<string | null>(null);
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
    <aside className={`inbox${closing ? " is-closing" : ""}`} aria-label="Your inbox">
      <header className="inbox-head">
        <span className="inbox-badge"><IconInbox size={17} /></span>
        <h2>{archived ? "Archived inbox" : "Inbox"}</h2>
        <Select ariaLabel="Sort the inbox" size="sm" value={sort} className="inbox-sort"
          options={[{ value: "new", label: "Newest first" }, { value: "old", label: "Oldest first" }, { value: "az", label: "A to Z" }]}
          onChange={(v) => { setSort(v as Sort); try { localStorage.setItem(SORT_KEY, v); } catch {} }} />
        <button type="button" className="icon-btn inbox-x" aria-label="Close the inbox" onClick={() => setOpenSaved(false)}><IconClose size={16} /></button>
      </header>

      {!archived && (
        <div className="inbox-add">
          <input ref={input} maxLength={200} placeholder="Add a card" aria-label="Add to your inbox"
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} disabled={pending} />
        </div>
      )}
      {msg && <p className={`inbox-msg ${msg.ok ? "is-ok" : "is-bad"}`} role="status">{msg.text}</p>}

      <div className="inbox-body">
        {items === null ? <SkeletonRows rows={3} lines={1} label="Loading your inbox" /> : sorted.length === 0 ? (
          archived ? <p className="inbox-empty">No archived items.</p> : (
            <div className="inbox-intro">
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
          <ul className="inbox-list">
            {sorted.map((it, i) => (
              <li key={it.id} className="inbox-item" style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}>
                <p>{it.title}</p>
                <small>{fmtAgo(it.createdAt)}</small>
                <div className="inbox-actions">
                  {!archived && (
                    <button type="button" className="btn-text btn-text-plain" onClick={() => setMoving(moving === it.id ? null : it.id)}><IconMove size={14} /> Move to board</button>
                  )}
                  <button type="button" className="btn-text btn-text-plain" disabled={pending}
                    onClick={() => run(() => setInboxArchived(it.id, !archived), archived ? "Back in your inbox." : "Archived.")}>
                    <IconArchive size={14} /> {archived ? "Restore" : "Archive"}
                  </button>
                  {confirmDel === it.id ? (
                    <button type="button" className="btn btn-danger btn-sm inbox-del" disabled={pending}
                      onClick={() => { setConfirmDel(null); run(() => deleteInbox(it.id), "Deleted for good."); }}>Delete for good</button>
                  ) : (
                    <button type="button" className="btn-text btn-text-plain" disabled={pending} onClick={() => setConfirmDel(it.id)}><IconTrash size={14} /> Delete</button>
                  )}
                </div>
                {moving === it.id && (
                  <InboxMove onPick={(listId) => start(async () => {
                    const r = await moveInboxToList(it.id, listId);
                    if (!r.ok) return setMsg({ ok: false, text: r.error });
                    setMoving(null);
                    setMsg({ ok: true, text: `Added as ${r.code}-${String(r.number).padStart(3, "0")}.` });
                    reload();
                    router.refresh();
                  })} />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <footer className="inbox-foot">
        <button type="button" className="btn-text btn-text-plain" onClick={() => { setArchived(!archived); setItems(null); }}>
          {archived ? "Back to the inbox" : "View archived items"}
        </button>
        <p><IconLock size={13} /> Your inbox is only visible to you</p>
      </footer>
    </aside>
  );
}

function InboxMove({ onPick }: { onPick: (listId: string) => void }) {
  const [targets, setTargets] = useState<MoveTarget[] | null>(null);
  const [boardId, setBoardId] = useState("");
  const [listId, setListId] = useState("");
  useEffect(() => { void loadTargets().then((t) => { setTargets(t); if (t[0]) setBoardId(t[0].id); }); }, []);
  if (!targets) return <p className="inbox-empty">Loading boards…</p>;
  const board = targets.find((t) => t.id === boardId);
  return (
    <div className="inbox-move">
      <Select ariaLabel="Board" size="sm" value={boardId} className="rt-block" options={targets.map((t) => ({ value: t.id, label: t.name, hint: t.code }))}
        onChange={(v) => { setBoardId(v); setListId(""); }} />
      <Select ariaLabel="List" size="sm" value={listId} placeholder="Pick a list…" className="rt-block"
        options={(board?.lists ?? []).map((l) => ({ value: l.id, label: l.name, disabled: l.kind !== "normal", hint: l.kind !== "normal" ? "Cards start in a normal list" : undefined }))}
        onChange={setListId} />
      <button type="button" className="btn btn-primary btn-sm" disabled={!listId} onClick={() => onPick(listId)}>Add to board</button>
    </div>
  );
}
