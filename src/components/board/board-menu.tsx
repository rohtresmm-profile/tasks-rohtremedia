"use client";

// Board menu (the "⋯" in the board bar), phase 4.5B. A right-hand drawer like
// Trello's, with our own items: Share, About this board, Visibility, Print and
// export, Star, Change background, Labels, Activity, Archived items,
// Collapse or expand all lists, Copy board, Make template, Close board.
// Each item opens its own view inside the drawer; a back arrow returns.
// Rendered in <body> so the board bar's blur cannot trap it.
import { useRouter } from "next/navigation";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { setBoardBackground } from "@/app/(app)/b/actions";
import {
  copyBoard, deleteBoard, deleteCardForever, deleteListForever, loadActivity, loadArchived, restoreList, saveAbout,
  setBoardClosed, setTemplate, type ArchivedItems, type BoardActivity,
} from "@/app/(app)/b/menu-actions";
import { setCardArchived } from "@/app/(app)/b/actions";
import { toggleStar } from "@/app/(app)/b/nav-actions";
import {
  IconArchive, IconBack, IconCheck, IconClock, IconClose, IconCollapse, IconCopy, IconDownload, IconExternal, IconLock, IconMore, IconPalette, IconPeople,
  IconPrint, IconStar, IconSwitch, IconTag, IconText, IconTrash,
} from "@/components/icons";
import { IconButton } from "@/components/ui/core/icon-button";
import { Row } from "@/components/ui/core/row";
import { PowerupsPanel } from "./powerups-panel";
import { BG_COLORS, BG_GRADIENTS, BG_PATTERNS, BG_PHOTOS, boardBg, boardBgThumb, type BgPreset } from "@/lib/board-bg";
import type { BoardLabel } from "@/lib/labels";
import { LabelsPanel } from "./labels-panel";
import { Sentence } from "./comments-panel";
import { daysLeft } from "@/lib/expiry";

const expiryText = (iso: string) => { const n = Math.max(0, daysLeft(iso)); return n === 0 ? "today" : `in ${n} day${n === 1 ? "" : "s"}`; };
import { Avatar } from "@/components/brand";
import { fmtDateTime } from "@/lib/format";
import { VIS, VisibilityList } from "@/components/board/board-visibility";
import type { Visibility } from "@/app/(app)/b/visibility-actions";

type Props = {
  boardId: string;
  code: string;
  name: string;
  description: string;
  background: string | null;
  labels: BoardLabel[];
  starred: boolean;
  isTemplate: boolean;
  closed: boolean;
  isAdmin: boolean;
  canManage: boolean;
  canEdit: boolean;
  visibility: Visibility; // 2026-12-17
  workspace: string;
};

type View = "menu" | "about" | "visibility" | "background" | "labels" | "powerups" | "activity" | "archived" | "export" | "copy" | "close" | "delete";
const TITLES: Record<View, string> = {
  menu: "Menu", about: "About this board", visibility: "Change visibility", background: "Change background", labels: "Labels", powerups: "Power-Ups", activity: "Activity",
  archived: "Archived items", export: "Print, export and share", copy: "Copy board", close: "Close board", delete: "Delete board",
};

/** Shows a background on the open board right away (before the save finishes). */
function preview(css: string) {
  document.querySelector<HTMLElement>(".board-page")?.style.setProperty("--board", css);
}

export function BoardMenu(p: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("menu");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [starred, setStarred] = useState(p.starred);
  const drawer = useRef<HTMLElement>(null);

  // Power-Ups opens only from the board bar's plug button: no back arrow to the menu then.
  const [direct, setDirect] = useState(false);
  const close = useCallback(() => { setOpen(false); setView("menu"); setMsg(null); setDirect(false); }, []);
  useEffect(() => setStarred(p.starred), [p.starred]);
  // The Power-Ups button in the board bar opens the menu on its Power-Ups page.
  useEffect(() => {
    const onOpen = () => { setMsg(null); setView("powerups"); setDirect(true); setOpen(true); };
    window.addEventListener("rt:open-powerups", onOpen);
    return () => window.removeEventListener("rt:open-powerups", onOpen);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(".rt-options")) return;
      if (view !== "menu" && !direct) setView("menu");
      else close();
    };
    window.addEventListener("keydown", onKey);
    // focus for the keyboard, without the focus ring a mouse user would see
    setTimeout(() => drawer.current?.querySelector<HTMLElement>("button, input, textarea")?.focus({ focusVisible: false } as FocusOptions), 0);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, view, close, direct]);

  const ok = (text: string) => setMsg({ ok: true, text });
  const bad = (text: string) => setMsg({ ok: false, text });
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, text: string, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (r.ok) { ok(text); after?.(); } else bad(r.error ?? "Something went wrong.");
      router.refresh();
    });

  const go = (v: View) => { setMsg(null); setView(v); };
  const Item = ({ icon, label, hint, onClick, danger }: { icon: React.ReactNode; label: string; hint?: string; onClick: () => void; danger?: boolean }) => (
    <button type="button" className={`dm-item${danger ? " is-danger" : ""}`} onClick={onClick}>
      <span className="dm-icon">{icon}</span>
      <span className="dm-text"><b>{label}</b>{hint && <small>{hint}</small>}</span>
    </button>
  );

  return (
    <>
      <IconButton size="md" label="Board menu" icon={<IconMore size={18} />} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} />
      {open && createPortal(
        <>
          <button type="button" className="drawer-scrim" aria-label="Close menu" onClick={close} />
          <aside className="drawer" role="dialog" aria-label={TITLES[view]} ref={drawer}>
            <header className="drawer-head">
              {view !== "menu" && !direct
                ? <button type="button" className="icon-btn" aria-label="Back to the menu" onClick={() => go("menu")}><IconBack size={18} /></button>
                : <span className="drawer-head-space" />}
              <h2>{TITLES[view]}</h2>
              <button type="button" className="icon-btn" aria-label="Close" onClick={close}><IconClose size={18} /></button>
            </header>
            <div className="drawer-body" key={view}>
              {msg && <p className={msg.ok ? "flash flash-ok dm-msg" : "field-error dm-msg"} role="status">{msg.text}</p>}

              {view === "menu" && (
                <nav className="dm" aria-label="Board menu">
                  <Item icon={<IconPeople size={18} />} label="Share" hint="Members, roles and the invite link"
                    onClick={() => { close(); window.dispatchEvent(new Event("rt:open-share")); }} />
                  <div className="dm-sep" />
                  <Item icon={<IconText size={18} />} label="About this board" hint={p.description ? "Name and description" : "Add a description to your board"} onClick={() => go("about")} />
                  <Item icon={VIS.find((o) => o.value === p.visibility)?.icon ?? <IconLock size={18} />} label={`Visibility: ${VIS.find((o) => o.value === p.visibility)?.label ?? "Private"}`} onClick={() => go("visibility")} />
                  <Item icon={<IconExternal size={18} />} label="Print, export and share" hint="JSON or CSV download, card links" onClick={() => go("export")} />
                  <Item icon={<IconStar size={18} filled={starred} />} label={starred ? "Unstar" : "Star"}
                    onClick={() => {
                      const next = !starred;
                      setStarred(next);
                      start(async () => { const r = await toggleStar(p.boardId, next); if (!r.ok) setStarred(!next); router.refresh(); });
                    }} />
                  <div className="dm-sep" />
                  <Item icon={<span className="dm-swatch" style={{ background: boardBgThumb(p.background, p.code) }} />} label="Change background" onClick={() => go("background")} />
                  <Item icon={<IconTag size={18} />} label="Labels" hint={`${p.labels.length} on this board`} onClick={() => go("labels")} />
                  <Item icon={<IconClock size={18} />} label="Activity" onClick={() => go("activity")} />
                  <Item icon={<IconArchive size={18} />} label="Archived items" onClick={() => go("archived")} />
                  <div className="dm-sep" />
                  <Item icon={<IconCollapse size={18} />} label="Collapse all lists"
                    onClick={() => { window.dispatchEvent(new CustomEvent("rt:collapse-all", { detail: { boardId: p.boardId, collapse: true } })); close(); }} />
                  <Item icon={<IconCollapse size={18} />} label="Expand all lists"
                    onClick={() => { window.dispatchEvent(new CustomEvent("rt:collapse-all", { detail: { boardId: p.boardId, collapse: false } })); close(); }} />
                  {p.isAdmin && <Item icon={<IconSwitch size={18} />} label="Copy board" hint="Lists, labels and optionally cards" onClick={() => go("copy")} />}
                  {p.isAdmin && (
                    <Item icon={<IconPalette size={18} />} label={p.isTemplate ? "Stop using as template" : "Make template"}
                      hint={p.isTemplate ? "It shows under Start with when creating a board" : "Offer this board's lists when creating a board"}
                      onClick={() => act(() => setTemplate(p.boardId, !p.isTemplate), p.isTemplate ? "No longer a template." : "This board is now a template.")} />
                  )}
                  {p.canManage && <Item icon={<IconArchive size={18} />} label={p.closed ? "Reopen board" : "Close board"} danger={!p.closed} onClick={() => go("close")} />}
                  {p.isAdmin && <Item icon={<IconTrash size={18} />} label="Delete board" hint="For good, with everything on it" danger onClick={() => go("delete")} />}
                </nav>
              )}

              {view === "visibility" && <VisibilityList boardId={p.boardId} value={p.visibility} workspace={p.workspace} canManage={p.canManage} onDone={(t, good) => (good ? ok(t) : bad(t))} />}
              {view === "about" && <About {...p} pending={pending} onSave={(n, d) => act(() => saveAbout(p.boardId, n, d), "Board details saved.")} />}
              {view === "background" && <Background {...p} pending={pending} onPick={(token) => {
                setMsg(null);
                preview(boardBg(token, p.code));
                start(async () => {
                  const r = await setBoardBackground(p.boardId, token);
                  if (!r.ok) { bad(r.error); preview(boardBg(p.background, p.code)); }
                  router.refresh();
                });
              }} />}
              {view === "labels" && <div className="dm-panel dm-lp"><LabelsPanel boardId={p.boardId} labels={p.labels} canEdit={p.canEdit} onDone={ok} onFail={bad} /></div>}
              {view === "powerups" && <PowerupsPanel boardId={p.boardId} code={p.code} canManage={p.canManage && !p.closed} onMsg={(o, t) => (o ? ok(t) : bad(t))} />}
              {view === "activity" && <Activity boardId={p.boardId} code={p.code} />}
              {view === "archived" && <Archived boardId={p.boardId} code={p.code} canManage={p.canManage} canEdit={p.canEdit} onMsg={(o, t) => (o ? ok(t) : bad(t))} />}
              {view === "export" && <Export code={p.code} boardId={p.canManage || p.isAdmin ? p.boardId : null} onMsg={(o, t) => (o ? ok(t) : bad(t))} />}
              {view === "copy" && <CopyBoard {...p} onMsg={(o, t) => (o ? ok(t) : bad(t))} />}
              {view === "delete" && <DeleteBoard boardId={p.boardId} code={p.code} name={p.name} />}
              {view === "close" && (
                <div className="dm-panel">
                  {p.closed ? (
                    <>
                      <p>This board is closed: it is hidden from everyone&apos;s board list and nobody can change it. Reopening shows it to its members again.</p>
                      <button type="button" className="btn btn-dark" disabled={pending} onClick={() => act(() => setBoardClosed(p.boardId, false), "Board reopened.")}>Reopen board</button>
                    </>
                  ) : (
                    <>
                      <p><b>Closing hides the board</b> from everyone&apos;s board list and stops changes. Nothing is deleted, and you can reopen it here or from the admin panel.</p>
                      <p className="dm-warn">Closing does not stop the 15-day clean-up: finished cards in the Done list are still deleted on schedule. Export the board first if you want a copy of their text.</p>
                      <button type="button" className="btn btn-warn" disabled={pending} onClick={() => act(() => setBoardClosed(p.boardId, true), "Board closed.", close)}>Close board</button>
                    </>
                  )}
                </div>
              )}
            </div>
          </aside>
        </>,
        document.body,
      )}
    </>
  );
}

// ---------------------------------------------------------------- views
function About({ name, description, canManage, pending, onSave }: Props & { pending: boolean; onSave: (n: string, d: string) => void }) {
  const [n, setN] = useState(name);
  const [d, setD] = useState(description);
  return (
    <div className="dm-panel">
      <label className="field"><span>Board name</span><input value={n} maxLength={80} readOnly={!canManage} onChange={(e) => setN(e.target.value)} /></label>
      <label className="field dm-gap"><span>Description</span>
        <textarea className="area" rows={6} maxLength={2000} value={d} readOnly={!canManage} onChange={(e) => setD(e.target.value)}
          placeholder="What is this board for? Client, channel, upload rhythm…" />
      </label>
      <p className="dm-note">{d.length.toLocaleString("en-IN")} / 2,000 characters</p>
      {canManage
        ? <button type="button" className="btn btn-dark btn-sm" disabled={pending || !n.trim() || (n === name && d === description)} onClick={() => onSave(n, d)}>Save</button>
        : <p className="dm-note">Only managers can change these.</p>}
    </div>
  );
}

function Background({ background, canManage, pending, onPick, code }: Props & { pending: boolean; onPick: (token: string | null) => void }) {
  const [mode, setMode] = useState<"color" | "gradient">("gradient");
  const [a, setA] = useState("#e11d2a");
  const [b, setB] = useState("#4a2f86");
  const [deg, setDeg] = useState(135);
  const custom = mode === "color" ? `c:${a}` : `g:${a},${b},${deg}`;
  const Swatches = ({ items }: { items: BgPreset[] }) => (
    <div className="swatches">
      {items.map((x) => (
        <button key={x.id} type="button" className={`swatch${x.thumb ? " swatch-photo" : ""}${background === `p:${x.id}` ? " is-on" : ""}`} style={{ background: x.thumb ?? x.css }}
          title={x.name} aria-label={x.name} aria-pressed={background === `p:${x.id}`} disabled={!canManage || pending} onClick={() => onPick(`p:${x.id}`)} />
      ))}
    </div>
  );
  return (
    <div>
      {!canManage && <p className="muted-sm">Only managers and admins can change the background.</p>}
      <h3 className="drawer-label">Photos <small className="bg-credit">from Unsplash</small></h3><Swatches items={BG_PHOTOS} />
      <h3 className="drawer-label">Colours</h3><Swatches items={BG_COLORS} />
      <h3 className="drawer-label">Gradients</h3><Swatches items={BG_GRADIENTS} />
      <h3 className="drawer-label">Patterns</h3><Swatches items={BG_PATTERNS} />
      <h3 className="drawer-label">Custom</h3>
      <div className="seg seg-sm" role="tablist">
        <button type="button" className={mode === "color" ? "is-on" : ""} onClick={() => setMode("color")}>One colour</button>
        <button type="button" className={mode === "gradient" ? "is-on" : ""} onClick={() => setMode("gradient")}>Gradient</button>
      </div>
      <div className="custom-bg">
        <div className="custom-preview" style={{ background: boardBg(custom, code) }} />
        <div className="custom-controls">
          <label className="color-pick"><input type="color" value={a} onChange={(e) => setA(e.target.value.toLowerCase())} aria-label="First colour" /><span>{a}</span></label>
          {mode === "gradient" && (
            <>
              <label className="color-pick"><input type="color" value={b} onChange={(e) => setB(e.target.value.toLowerCase())} aria-label="Second colour" /><span>{b}</span></label>
              <label className="angle-pick"><span>Angle {deg}°</span><input type="range" min={0} max={360} step={5} value={deg} onChange={(e) => setDeg(Number(e.target.value))} aria-label="Gradient angle" /></label>
            </>
          )}
        </div>
      </div>
      <div className="drawer-actions">
        <button type="button" className="btn btn-primary btn-sm" disabled={!canManage || pending} onClick={() => onPick(custom)}>Use this background</button>
        <button type="button" className="btn-text btn-text-plain" disabled={!canManage || pending} onClick={() => onPick(null)}>Reset to default</button>
      </div>
    </div>
  );
}

function DeleteBoard({ boardId, code, name }: { boardId: string; code: string; name: string }) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const ok = typed.trim().toUpperCase() === code;
  return (
    <div className="dm-panel">
      <p><b>Delete {name} ({code}) for good?</b></p>
      <p>Every list and card on it is deleted from the database, with their text, links, checklists, labels, custom fields, comments and activity, and their uploaded files from storage. Its members lose access. <b>This cannot be undone.</b></p>
      <p className="dm-note">To keep it but hide it, use Close board instead. Export it first (Print, export and share) if you want a copy.</p>
      <label className="lp-field"><span>Type the board code <b>{code}</b> to confirm</span>
        <input className="pk-search" value={typed} autoFocus autoComplete="off" spellCheck={false} onChange={(e) => { setTyped(e.target.value); setErr(""); }} />
      </label>
      {err && <p className="field-msg">{err}</p>}
      <button type="button" className="btn btn-danger" disabled={!ok || pending}
        onClick={() => start(async () => {
          const r = await deleteBoard(boardId, typed);
          if (!r.ok) { setErr(r.error); return; }
          router.push("/boards");
          router.refresh();
        })}>
        {pending ? "Deleting…" : "Delete board for good"}
      </button>
    </div>
  );
}

function Activity({ boardId, code }: { boardId: string; code: string }) {
  const [rows, setRows] = useState<BoardActivity[] | null>(null);
  useEffect(() => { void loadActivity(boardId).then(setRows); }, [boardId]);
  if (!rows) return <SkeletonRows rows={6} avatar label="Loading activity" />;
  if (!rows.length) return <p className="muted-sm">Nothing has happened on this board yet.</p>;
  return (
    <ol className="dm-activity">
      {rows.map((r) => (
        <li key={r.id} className="dm-act">
          <Avatar name={r.who} size={26} />
          <div>
            {r.parts
              ? <p><b>{r.who}</b> <Sentence parts={r.parts} /></p>
              : <p><b>{r.who}</b> {r.text}{r.cardNumber ? <> · <a href={`/b/${code}?card=${r.cardNumber}`}>{code}-{String(r.cardNumber).padStart(3, "0")}</a></> : null}</p>}
            <time dateTime={r.at} title={fmtDateTime(r.at)}>{r.when}</time>
          </div>
        </li>
      ))}
    </ol>
  );
}

function Archived({ boardId, code, canManage, canEdit, onMsg }: { boardId: string; code: string; canManage: boolean; canEdit: boolean; onMsg: (ok: boolean, t: string) => void }) {
  const router = useRouter();
  const [items, setItems] = useState<ArchivedItems | null>(null);
  const [tab, setTab] = useState<"cards" | "lists">("cards");
  const [confirm, setConfirm] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const reload = useCallback(() => { void loadArchived(boardId).then(setItems); }, [boardId]);
  useEffect(() => reload(), [reload]);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, t: string) =>
    start(async () => { const r = await fn(); onMsg(r.ok, r.ok ? t : r.error ?? "Something went wrong."); reload(); router.refresh(); });
  if (!items) return <SkeletonRows rows={4} label="Loading archived items" />;
  return (
    <div className="dm-panel">
      <div className="seg seg-sm" role="tablist">
        <button type="button" className={tab === "cards" ? "is-on" : ""} onClick={() => setTab("cards")}>Cards ({items.cards.length})</button>
        <button type="button" className={tab === "lists" ? "is-on" : ""} onClick={() => setTab("lists")}>Lists ({items.lists.length})</button>
      </div>
      <p className="dm-note">Everything archived is deleted for good 15 days after archiving (a list with all its cards). Restore it before then to keep it.</p>
      {tab === "cards" ? (
        <ul className="dm-archived">
          {items.cards.length === 0 && <li className="muted-sm">No archived cards.</li>}
          {items.cards.map((c) => (
            <li key={c.id}>
              <span className="dm-arch-text"><a href={`/b/${code}?card=${c.number}`}><b>{c.title}</b></a><small>{code}-{String(c.number).padStart(3, "0")} · archived {c.when}{c.expiresAt ? ` · deleted ${expiryText(c.expiresAt)}` : ""}</small></span>
              {canEdit && <button type="button" className="btn btn-light btn-sm" disabled={pending} onClick={() => run(() => setCardArchived(c.id, false), "Card sent back to the board.")}>Restore</button>}
              {canManage && (confirm === c.id ? (
                <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={() => { setConfirm(null); run(() => deleteCardForever(c.id), "Card deleted for good."); }}>Delete for good</button>
              ) : (
                <button type="button" className="btn-text" onClick={() => setConfirm(c.id)}>Delete</button>
              ))}
            </li>
          ))}
        </ul>
      ) : (
        <ul className="dm-archived">
          {items.lists.length === 0 && <li className="muted-sm">No archived lists.</li>}
          {items.lists.map((l) => (
            <li key={l.id}>
              <span className="dm-arch-text"><b>{l.name}</b><small>archived {l.when} · deleted with its cards {expiryText(l.expiresAt)}</small></span>
              {canManage && <button type="button" className="btn btn-light btn-sm" disabled={pending} onClick={() => run(() => restoreList(l.id), "List sent back to the board.")}>Restore</button>}
              {canManage && (confirm === l.id ? (
                <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={() => { setConfirm(null); run(() => deleteListForever(l.id), "List deleted for good, with its cards."); }}>Delete for good</button>
              ) : (
                <button type="button" className="btn-text" onClick={() => setConfirm(l.id)}>Delete</button>
              ))}
            </li>
          ))}
        </ul>
      )}
      {confirm && <p className="dm-warn">{tab === "lists"
        ? "Deleting removes the list and every card in it, with their activity and files, from the database and storage. This cannot be undone. Click “Delete for good” to confirm."
        : "Deleting removes the card, its activity and its files from the database and storage. This cannot be undone. Click “Delete for good” to confirm."}</p>}
    </div>
  );
}

function Export({ code, boardId, onMsg }: { code: string; boardId: string | null; onMsg: (ok: boolean, t: string) => void }) {
  const link = typeof window !== "undefined" ? `${window.location.origin}/b/${code}` : "";
  const file = (format: "json" | "csv", name: string, note: string) => (
    <a className="ui-row" data-plain="" href={`/b/${code}/export?format=${format}`} download>
      <span className="ui-row-icon"><IconDownload size={18} /></span>
      <span className="ui-row-text"><span>{name}</span><small>{note}</small></span>
    </a>
  );
  return (
    <div className="bd-export">
      <p className="ui-help">Download this board before the 15-day clean-up removes finished cards. Files are not included: each card has its own ZIP download with its uploads.</p>
      <div className="bd-rows" role="group" aria-label="Download and print">
        {file("json", "Download JSON", "Everything on the board")}
        {file("csv", "Download CSV", "One row per card")}
        <Row icon={<IconPrint size={18} />} note="Opens your browser's print window" onClick={() => window.print()}>Print the board</Row>
      </div>
      <div className="ui-row-line" role="separator" />
      <CopyField label="Link to this board" value={link} help="Only people on this board (and admins) can open it." okText="Board link copied." onMsg={onMsg} />
      {boardId && <CopyField label="Board ID (for n8n and the API)" value={boardId} help="List IDs and API keys are in Admin > Developers." okText="Board ID copied." onMsg={onMsg} />}
    </div>
  );
}

/** Something to copy: the text in a field, and a button that shows a tick once it is copied. */
function CopyField({ label, value, help, okText, onMsg }: { label: string; value: string; help: string; okText: string; onMsg: (ok: boolean, t: string) => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); onMsg(true, okText); } catch { onMsg(false, "Could not copy."); }
  };
  return (
    <div className="ui-field">
      <span>{label}</span>
      <div className="bd-copy">
        <input className="ui-input" readOnly value={value} aria-label={label} onFocus={(e) => e.currentTarget.select()} />
        <IconButton size="md" outlined label="Copy" icon={copied ? <IconCheck size={18} /> : <IconCopy size={18} />} onClick={() => void copy()} />
      </div>
      <small>{help}</small>
    </div>
  );
}

function CopyBoard({ boardId, name, onMsg }: Props & { onMsg: (ok: boolean, t: string) => void }) {
  const router = useRouter();
  const [n, setN] = useState(`${name} copy`);
  const [c, setC] = useState("");
  const [withCards, setWithCards] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="dm-panel">
      <label className="field"><span>New board name</span><input value={n} maxLength={80} onChange={(e) => setN(e.target.value)} /></label>
      <label className="field dm-gap"><span>New code</span><input value={c} maxLength={6} className="upper" placeholder="ABC" onChange={(e) => setC(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} /></label>
      <label className="dm-check"><input type="checkbox" checked={withCards} onChange={(e) => setWithCards(e.target.checked)} /> Also copy the cards in normal lists</label>
      <p className="dm-note">Copies lists, their Ready/Done flags, labels and the background. Cards (if chosen) keep titles, description, script, due date and labels. Never copied: files, links, members, publish state, expiry dates.</p>
      <button type="button" className="btn btn-dark btn-sm" disabled={pending || !n.trim() || c.length < 2}
        onClick={() => start(async () => {
          const r = await copyBoard(boardId, n, c, withCards);
          if (!r.ok) return onMsg(false, r.error);
          router.push(`/b/${r.code}`);
        })}>{pending ? "Copying…" : "Create copy"}</button>
    </div>
  );
}
