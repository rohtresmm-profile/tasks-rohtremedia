"use client";

// Board menu (the "⋯" in the board bar), phase 4.5B; new design P4, 2026-12-26.
// Share, About this board, Visibility, Print and export, Star, Change
// background, Labels, Activity, Archived items, Collapse or expand all lists,
// Copy board, Make template, Close board, Delete board. What needs more than a
// click opens inside the same popup, with a back arrow.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { setBoardBackground, setCardArchived } from "@/app/(app)/b/actions";
import {
  copyBoard, deleteBoard, deleteCardForever, deleteListForever, loadActivity, loadArchived, restoreList, saveAbout,
  setBoardClosed, setTemplate, type ArchivedItems, type BoardActivity,
} from "@/app/(app)/b/menu-actions";
import { toggleStar } from "@/app/(app)/b/nav-actions";
import type { Visibility } from "@/app/(app)/b/visibility-actions";
import { Avatar } from "@/components/brand";
import {
  IconArchive, IconClock, IconCollapse, IconDownload, IconExternal, IconLock, IconMore, IconPalette, IconPeople, IconPrint, IconStar, IconSwitch, IconTag, IconText, IconTrash,
} from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { CopyField } from "@/components/ui/core/copy-field";
import { IconButton } from "@/components/ui/core/icon-button";
import { Menu, MenuItem, MenuLine } from "@/components/ui/core/menu";
import { Row } from "@/components/ui/core/row";
import { usePopup } from "@/components/ui/core/steps";
import { Tabs } from "@/components/ui/core/tabs";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { BG_COLORS, BG_GRADIENTS, BG_PATTERNS, BG_PHOTOS, boardBg, boardBgThumb, type BgPreset } from "@/lib/board-bg";
import { daysLeft } from "@/lib/expiry";
import { fmtDateTime } from "@/lib/format";
import type { BoardLabel } from "@/lib/labels";
import { VIS, VisibilityList } from "./board-visibility";
import { afterPopup, Ask, WithPopup } from "./card-parts";
import { Sentence } from "./comments-panel";
import { LabelsPanel } from "./labels-panel";
import { useMessage, type Say } from "./use-message";

const expiryText = (iso: string) => { const n = Math.max(0, daysLeft(iso)); return n === 0 ? "today" : `in ${n} day${n === 1 ? "" : "s"}`; };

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

/** Shows a background on the open board right away (before the save finishes). */
function preview(css: string) {
  document.querySelector<HTMLElement>(".board-page")?.style.setProperty("--board", css);
}

export function BoardMenu(p: Props) {
  const router = useRouter();
  const [say, message] = useMessage();
  const [, start] = useTransition();
  const [starred, setStarred] = useState(p.starred);
  useEffect(() => setStarred(p.starred), [p.starred]);
  const vis = VIS.find((o) => o.value === p.visibility);
  const lists = (collapse: boolean) => window.dispatchEvent(new CustomEvent("rt:collapse-all", { detail: { boardId: p.boardId, collapse } }));
  const ok = (text: string) => say(true, text);
  const bad = (text: string) => say(false, text);

  return (
    <>
      <Menu label="Board menu" width={340} align="end" className="bd-tall" trigger={<IconButton size="md" label="Board menu" icon={<IconMore size={18} />} />}
        steps={{
          about: { title: "About this board", content: <About {...p} say={say} /> },
          visibility: { title: "Change visibility", content: <VisibilityList boardId={p.boardId} value={p.visibility} workspace={p.workspace} canManage={p.canManage} onDone={(text, good) => say(good, text)} /> },
          export: { title: "Print, export and share", content: <Export code={p.code} boardId={p.canManage || p.isAdmin ? p.boardId : null} say={say} /> },
          background: { title: "Change background", content: <Background {...p} say={say} /> },
          labels: { title: "Labels", bare: true, content: <WithPopup>{(popup) => <LabelsPanel boardId={p.boardId} labels={p.labels} canEdit={p.canEdit} onBack={popup.back} onClose={popup.close} onDone={ok} onFail={bad} />}</WithPopup> },
          activity: { title: "Activity", content: <Activity boardId={p.boardId} code={p.code} /> },
          archived: { title: "Archived items", content: <Archived boardId={p.boardId} code={p.code} canManage={p.canManage} canEdit={p.canEdit} say={say} /> },
          copy: { title: "Copy board", content: <CopyBoard {...p} say={say} /> },
          close: { title: p.closed ? "Reopen board" : "Close board", content: <CloseBoard {...p} say={say} /> },
          delete: { title: "Delete board", content: <DeleteBoard boardId={p.boardId} code={p.code} name={p.name} /> },
        }}>
        <MenuItem icon={<IconPeople size={18} />} onSelect={() => afterPopup(() => window.dispatchEvent(new Event("rt:open-share")))}>Share</MenuItem>
        <MenuLine />
        <MenuItem icon={<IconText size={18} />} step="about">About this board</MenuItem>
        <MenuItem icon={vis?.icon ?? <IconLock size={18} />} step="visibility">{`Visibility: ${vis?.label ?? "Private"}`}</MenuItem>
        <MenuItem icon={<IconExternal size={18} />} step="export">Print, export and share</MenuItem>
        <MenuItem icon={<IconStar size={18} filled={starred} />} keepOpen onSelect={() => {
          const next = !starred;
          setStarred(next);
          start(async () => { const r = await toggleStar(p.boardId, next); if (!r.ok) { setStarred(!next); bad("Could not change the star. Try again."); } router.refresh(); });
        }}>{starred ? "Unstar" : "Star"}</MenuItem>
        <MenuLine />
        <MenuItem icon={<span className="bd-bg-dot" style={{ background: boardBgThumb(p.background, p.code) }} />} step="background">Change background</MenuItem>
        <MenuItem icon={<IconTag size={18} />} step="labels">Labels</MenuItem>
        <MenuItem icon={<IconClock size={18} />} step="activity">Activity</MenuItem>
        <MenuItem icon={<IconArchive size={18} />} step="archived">Archived items</MenuItem>
        <MenuLine />
        <MenuItem icon={<IconCollapse size={18} />} onSelect={() => lists(true)}>Collapse all lists</MenuItem>
        <MenuItem icon={<IconCollapse size={18} />} onSelect={() => lists(false)}>Expand all lists</MenuItem>
        {p.isAdmin && <MenuItem icon={<IconSwitch size={18} />} step="copy">Copy board</MenuItem>}
        {p.isAdmin && (
          <MenuItem icon={<IconPalette size={18} />} onSelect={() => start(async () => {
            const r = await setTemplate(p.boardId, !p.isTemplate);
            say(r.ok, r.ok ? (p.isTemplate ? "No longer a template." : "This board is now a template.") : r.error ?? "Something went wrong.");
            router.refresh();
          })}>{p.isTemplate ? "Stop using as template" : "Make template"}</MenuItem>
        )}
        {(p.canManage || p.isAdmin) && <MenuLine />}
        {p.canManage && <MenuItem icon={<IconArchive size={18} />} danger={!p.closed} step="close">{p.closed ? "Reopen board" : "Close board"}</MenuItem>}
        {p.isAdmin && <MenuItem icon={<IconTrash size={18} />} danger step="delete">Delete board</MenuItem>}
      </Menu>
      {message}
    </>
  );
}

// ---------------------------------------------------------------- pages
function About({ boardId, name, description, canManage, say }: Props & { say: Say }) {
  const router = useRouter();
  const [n, setN] = useState(name);
  const [d, setD] = useState(description);
  const [pending, start] = useTransition();
  return (
    <div className="bd-form">
      <label className="ui-field"><span>Board name</span><input className="ui-input" value={n} maxLength={80} readOnly={!canManage} onChange={(e) => setN(e.target.value)} /></label>
      <label className="ui-field"><span>Description</span>
        <textarea className="ui-input" rows={6} maxLength={2000} value={d} readOnly={!canManage} onChange={(e) => setD(e.target.value)} placeholder="What is this board for? Client, channel, upload rhythm…" />
        <small>{d.length.toLocaleString("en-IN")} / 2,000 characters</small>
      </label>
      {canManage
        ? <Button kind="primary" size="md" full loading={pending} disabled={!n.trim() || (n === name && d === description)}
            onClick={() => start(async () => {
              const r = await saveAbout(boardId, n, d);
              say(r.ok, r.ok ? "Board details saved." : r.error ?? "Something went wrong.");
              router.refresh();
            })}>Save</Button>
        : <p className="ui-help">Only managers can change these.</p>}
    </div>
  );
}

function Background({ boardId, background, canManage, code, say }: Props & { say: Say }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<"color" | "gradient">("gradient");
  const [a, setA] = useState("#e11d2a");
  const [b, setB] = useState("#4a2f86");
  const [deg, setDeg] = useState(135);
  const custom = mode === "color" ? `c:${a}` : `g:${a},${b},${deg}`;
  const off = !canManage || pending;
  const pick = (token: string | null) => {
    preview(boardBg(token, code));
    start(async () => {
      const r = await setBoardBackground(boardId, token);
      if (!r.ok) { say(false, r.error); preview(boardBg(background, code)); }
      router.refresh();
    });
  };
  const group = (name: React.ReactNode, items: BgPreset[]) => (
    <div className="ui-field">
      <span>{name}</span>
      <div className="bd-bgs">
        {items.map((x) => (
          <button key={x.id} type="button" className="bd-bg" style={{ background: x.thumb ?? x.css }} title={x.name} aria-label={x.name} aria-pressed={background === `p:${x.id}`} disabled={off} onClick={() => pick(`p:${x.id}`)} />
        ))}
      </div>
    </div>
  );
  return (
    <div className="bd-form">
      {!canManage && <p className="ui-help">Only managers and admins can change the background.</p>}
      {group(<>Photos <small>from Unsplash</small></>, BG_PHOTOS)}
      {group("Colours", BG_COLORS)}
      {group("Gradients", BG_GRADIENTS)}
      {group("Patterns", BG_PATTERNS)}
      <div className="ui-field">
        <span>Custom</span>
        <Tabs size="sm" full label="Kind of background" value={mode} onChange={(v) => setMode(v as "color" | "gradient")} items={[{ value: "color", label: "One colour" }, { value: "gradient", label: "Gradient" }]} />
      </div>
      <div className="bd-bg-preview" style={{ background: boardBg(custom, code) }} />
      <div className="bd-bg-colours">
        <label><input type="color" value={a} onChange={(e) => setA(e.target.value.toLowerCase())} aria-label="First colour" />{a}</label>
        {mode === "gradient" && <label><input type="color" value={b} onChange={(e) => setB(e.target.value.toLowerCase())} aria-label="Second colour" />{b}</label>}
      </div>
      {mode === "gradient" && (
        <label className="ui-field"><span>Angle {deg}°</span><input type="range" className="bd-range" min={0} max={360} step={5} value={deg} onChange={(e) => setDeg(Number(e.target.value))} aria-label="Gradient angle" /></label>
      )}
      <div className="cd-acts">
        <Button size="md" disabled={off} onClick={() => pick(null)}>Reset to default</Button>
        <Button size="md" kind="primary" disabled={off} onClick={() => pick(custom)}>Use this background</Button>
      </div>
    </div>
  );
}

function CloseBoard({ boardId, closed, say }: Props & { say: Say }) {
  const router = useRouter();
  const popup = usePopup();
  const [pending, start] = useTransition();
  const set = (next: boolean, text: string) => start(async () => {
    const r = await setBoardClosed(boardId, next);
    say(r.ok, r.ok ? text : r.error ?? "Something went wrong.");
    if (r.ok) popup.close();
    router.refresh();
  });
  if (closed) {
    return (
      <div className="bd-form">
        <p className="ui-help">This board is closed: it is hidden from everyone&apos;s board list and nobody can change it. Reopening shows it to its members again.</p>
        <Button kind="primary" size="md" full loading={pending} onClick={() => set(false, "Board reopened.")}>Reopen board</Button>
      </div>
    );
  }
  return (
    <div className="bd-form">
      <p className="ui-help"><b>Closing hides the board</b> from everyone&apos;s board list and stops changes. Nothing is deleted, and you can reopen it here or from the admin panel.</p>
      <p className="bd-warn">Closing does not stop the 15-day clean-up: finished cards in the Done list are still deleted on schedule. Export the board first if you want a copy of their text.</p>
      <Button kind="danger" size="md" full loading={pending} onClick={() => set(true, "Board closed.")}>Close board</Button>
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
    <div className="bd-form">
      <p className="ui-help"><b>Delete {name} ({code}) for good?</b> Every list and card on it is deleted from the database, with their text, links, checklists, labels, custom fields, comments and activity, and their uploaded files from storage. Its members lose access. <b>This cannot be undone.</b></p>
      <p className="ui-help">To keep it but hide it, use Close board instead. Export it first (Print, export and share) if you want a copy.</p>
      <label className="ui-field"><span>Type the board code <b>{code}</b> to confirm</span>
        <input className="ui-input" value={typed} autoComplete="off" spellCheck={false} aria-invalid={Boolean(err) || undefined} onChange={(e) => { setTyped(e.target.value); setErr(""); }} />
        {err && <span className="ui-error">{err}</span>}
      </label>
      <Button kind="danger" size="md" full loading={pending} disabled={!ok}
        onClick={() => start(async () => {
          const r = await deleteBoard(boardId, typed);
          if (!r.ok) { setErr(r.error); return; }
          router.push("/boards");
          router.refresh();
        })}>Delete board for good</Button>
    </div>
  );
}

function Activity({ boardId, code }: { boardId: string; code: string }) {
  const [rows, setRows] = useState<BoardActivity[] | null>(null);
  useEffect(() => { void loadActivity(boardId).then(setRows); }, [boardId]);
  if (!rows) return <SkeletonRows rows={6} avatar label="Loading activity" />;
  if (!rows.length) return <p className="ui-help">Nothing has happened on this board yet.</p>;
  return (
    <ol className="bd-events">
      {rows.map((r) => (
        <li key={r.id}>
          <Avatar name={r.who} size={28} />
          <div>
            {r.parts
              ? <p><b>{r.who}</b> <Sentence parts={r.parts} /></p>
              : <p><b>{r.who}</b> {r.text}{r.cardNumber ? <> · <Link className="feed-link" scroll={false} href={`/b/${code}?card=${r.cardNumber}`}>{code}-{String(r.cardNumber).padStart(3, "0")}</Link></> : null}</p>}
            <time dateTime={r.at} title={fmtDateTime(r.at)}>{r.when}</time>
          </div>
        </li>
      ))}
    </ol>
  );
}

function Archived({ boardId, code, canManage, canEdit, say }: { boardId: string; code: string; canManage: boolean; canEdit: boolean; say: Say }) {
  const router = useRouter();
  const popup = usePopup();
  const [items, setItems] = useState<ArchivedItems | null>(null);
  const [tab, setTab] = useState<"cards" | "lists">("cards");
  const [confirm, setConfirm] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const reload = useCallback(() => { void loadArchived(boardId).then(setItems); }, [boardId]);
  useEffect(() => reload(), [reload]);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, t: string) =>
    start(async () => { const r = await fn(); say(r.ok, r.ok ? t : r.error ?? "Something went wrong."); reload(); router.refresh(); });
  if (!items) return <SkeletonRows rows={4} label="Loading archived items" />;
  const rows = tab === "cards"
    ? items.cards.map((c) => ({
        id: c.id, name: c.title, href: `/b/${code}?card=${c.number}` as string | null,
        meta: `${code}-${String(c.number).padStart(3, "0")} · archived ${c.when}${c.expiresAt ? ` · deleted ${expiryText(c.expiresAt)}` : ""}`,
        restore: canEdit ? () => run(() => setCardArchived(c.id, false), "Card sent back to the board.") : null,
        ask: "Delete this card, its activity and its files from the database and storage? This cannot be undone.",
        remove: () => run(() => deleteCardForever(c.id), "Card deleted for good."),
      }))
    : items.lists.map((l) => ({
        id: l.id, name: l.name, href: null,
        meta: `archived ${l.when} · deleted with its cards ${expiryText(l.expiresAt)}`,
        restore: canManage ? () => run(() => restoreList(l.id), "List sent back to the board.") : null,
        ask: "Delete this list and every card in it, with their activity and files, from the database and storage? This cannot be undone.",
        remove: () => run(() => deleteListForever(l.id), "List deleted for good, with its cards."),
      }));
  return (
    <div className="bd-form">
      <Tabs size="sm" full label="Archived cards or lists" value={tab} onChange={(v) => { setTab(v as "cards" | "lists"); setConfirm(null); }}
        items={[{ value: "cards", label: "Cards", count: items.cards.length }, { value: "lists", label: "Lists", count: items.lists.length }]} />
      <p className="ui-help">Everything archived is deleted for good 15 days after archiving (a list with all its cards). Restore it before then to keep it.</p>
      {rows.length === 0 && <p className="bd-none">{tab === "cards" ? "No archived cards." : "No archived lists."}</p>}
      <ul className="bd-kept">
        {rows.map((r) => (
          <li key={r.id}>
            <div>
              {r.href ? <Link href={r.href} scroll={false} title={r.name} onClick={popup.close}>{r.name}</Link> : <b title={r.name}>{r.name}</b>}
              <small>{r.meta}</small>
            </div>
            {confirm === r.id
              ? <Ask yes="Delete for good" busy={pending} onNo={() => setConfirm(null)} onYes={() => { setConfirm(null); r.remove(); }}>{r.ask}</Ask>
              : (r.restore || canManage) && (
                <div className="cd-acts">
                  {canManage && <Button size="sm" risky disabled={pending} onClick={() => setConfirm(r.id)}>Delete</Button>}
                  {r.restore && <Button size="sm" disabled={pending} onClick={r.restore}>Restore</Button>}
                </div>
              )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Export({ code, boardId, say }: { code: string; boardId: string | null; say: Say }) {
  const link = typeof window !== "undefined" ? `${window.location.origin}/b/${code}` : "";
  const file = (format: "json" | "csv", name: string, note: string) => (
    <a className="ui-row" data-plain="" href={`/b/${code}/export?format=${format}`} download>
      <span className="ui-row-icon"><IconDownload size={18} /></span>
      <span className="ui-row-text"><span>{name}</span><small>{note}</small></span>
    </a>
  );
  return (
    <div className="bd-form">
      <p className="ui-help">Download this board before the 15-day clean-up removes finished cards. Files are not included: each card has its own ZIP download with its uploads.</p>
      <div className="bd-rows" role="group" aria-label="Download and print">
        {file("json", "Download JSON", "Everything on the board")}
        {file("csv", "Download CSV", "One row per card")}
        <Row icon={<IconPrint size={18} />} note="Opens your browser's print window" onClick={() => window.print()}>Print the board</Row>
      </div>
      <div className="ui-row-line" role="separator" />
      <CopyField label="Link to this board" value={link} help="Only people on this board (and admins) can open it." onCopied={(ok) => say(ok, ok ? "Board link copied." : "Could not copy the link.")} />
      {boardId && <CopyField label="Board ID (for n8n and the API)" value={boardId} help="List IDs and API keys are in Admin > Developers." onCopied={(ok) => say(ok, ok ? "Board ID copied." : "Could not copy.")} />}
    </div>
  );
}

function CopyBoard({ boardId, name, say }: Props & { say: Say }) {
  const router = useRouter();
  const [n, setN] = useState(`${name} copy`);
  const [c, setC] = useState("");
  const [withCards, setWithCards] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="bd-form">
      <label className="ui-field"><span>New board name</span><input className="ui-input" value={n} maxLength={80} onChange={(e) => setN(e.target.value)} /></label>
      <label className="ui-field"><span>New code</span><input className="ui-input" value={c} maxLength={6} placeholder="ABC" onChange={(e) => setC(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} /></label>
      <div className="bd-ticks"><label><input type="checkbox" className="bd-check" checked={withCards} onChange={(e) => setWithCards(e.target.checked)} />Also copy the cards in normal lists</label></div>
      <p className="ui-help">Copies lists, their Ready/Done flags, labels and the background. Cards (if chosen) keep titles, description, script, due date and labels. Never copied: files, links, members, publish state, expiry dates.</p>
      <Button kind="primary" size="md" full loading={pending} disabled={!n.trim() || c.length < 2}
        onClick={() => start(async () => {
          const r = await copyBoard(boardId, n, c, withCards);
          if (!r.ok) return say(false, r.error);
          router.push(`/b/${r.code}`);
        })}>Create copy</Button>
    </div>
  );
}
