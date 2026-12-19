"use client";

// The Archived page: tabs for cards, lists and closed boards, each with when
// it was archived, when the 15-day rule deletes it, and Restore / Delete.
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { setCardArchived } from "@/app/(app)/b/actions";
import { deleteCardForever, deleteListForever, restoreList, setBoardClosed } from "@/app/(app)/b/menu-actions";
import { IconArchive } from "@/components/icons";
import { daysLeft } from "@/lib/expiry";
import { fmtAgo, fmtDateTime } from "@/lib/format";

export type ArchivedCard = { id: string; code: string; number: number; title: string; boardCode: string; boardName: string; archivedAt: string; expiresAt: string | null; canRestore: boolean; canDelete: boolean };
export type ArchivedList = { id: string; name: string; boardCode: string; boardName: string; archivedAt: string; expiresAt: string; canRestore: boolean; canDelete: boolean };
export type ArchivedBoard = { id: string; code: string; name: string; closedAt: string; canReopen: boolean };

const left = (iso: string) => { const n = Math.max(0, daysLeft(iso)); return n === 0 ? "today" : `in ${n} day${n === 1 ? "" : "s"}`; };

export function ArchivedView({ cards, lists, boards }: { cards: ArchivedCard[]; lists: ArchivedList[]; boards: ArchivedBoard[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<"cards" | "lists" | "boards">("cards");
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, text: string) => start(async () => {
    const r = await fn();
    setMsg({ ok: r.ok, text: r.ok ? text : r.error ?? "Something went wrong." });
    router.refresh();
  });
  const needle = q.trim().toLowerCase();
  const hit = (...xs: string[]) => !needle || xs.join(" ").toLowerCase().includes(needle);

  return (
    <div className="arch">
      <div className="arch-bar">
        <div className="seg" role="tablist" aria-label="Archived">
          <button type="button" role="tab" aria-selected={tab === "cards"} className={tab === "cards" ? "is-on" : ""} onClick={() => setTab("cards")}>Cards ({cards.length})</button>
          <button type="button" role="tab" aria-selected={tab === "lists"} className={tab === "lists" ? "is-on" : ""} onClick={() => setTab("lists")}>Lists ({lists.length})</button>
          <button type="button" role="tab" aria-selected={tab === "boards"} className={tab === "boards" ? "is-on" : ""} onClick={() => setTab("boards")}>Closed boards ({boards.length})</button>
        </div>
        <input className="pk-search arch-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search archived" aria-label="Search archived items" />
      </div>
      {msg && <p className={msg.ok ? "flash flash-ok" : "field-error"} role="status">{msg.text}</p>}

      {tab === "cards" && (
        <ul className="arch-list">
          {cards.filter((c) => hit(c.code, c.title, c.boardName)).map((c) => (
            <li key={c.id} className="arch-row">
              <span className="arch-icon"><IconArchive size={18} /></span>
              <span className="arch-text">
                <Link href={`/b/${c.boardCode}?card=${c.number}`}><b>{c.title}</b></Link>
                <small>{c.code} · {c.boardName} · archived {fmtAgo(c.archivedAt)}</small>
              </span>
              {c.expiresAt && <span suppressHydrationWarning className={`arch-when${daysLeft(c.expiresAt) <= 3 ? " is-warn" : ""}`} title={fmtDateTime(c.expiresAt)}>Deleted {left(c.expiresAt)}</span>}
              {c.canRestore && <button type="button" className="btn btn-light btn-sm" disabled={pending} onClick={() => run(() => setCardArchived(c.id, false), `${c.code} is back on its board.`)}>Restore</button>}
              {c.canDelete && (confirm === c.id
                ? <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={() => { setConfirm(null); run(() => deleteCardForever(c.id), `${c.code} deleted for good.`); }}>Delete for good</button>
                : <button type="button" className="btn-text" onClick={() => setConfirm(c.id)}>Delete</button>)}
            </li>
          ))}
          {cards.length === 0 && <li className="arch-empty">No archived cards.</li>}
        </ul>
      )}

      {tab === "lists" && (
        <ul className="arch-list">
          {lists.filter((l) => hit(l.name, l.boardName)).map((l) => (
            <li key={l.id} className="arch-row">
              <span className="arch-icon"><IconArchive size={18} /></span>
              <span className="arch-text">
                <Link href={`/b/${l.boardCode}`}><b>{l.name}</b></Link>
                <small>List on {l.boardName} · archived {fmtAgo(l.archivedAt)}</small>
              </span>
              <span suppressHydrationWarning className={`arch-when${daysLeft(l.expiresAt) <= 3 ? " is-warn" : ""}`} title={fmtDateTime(l.expiresAt)}>Deleted with its cards {left(l.expiresAt)}</span>
              {l.canRestore && <button type="button" className="btn btn-light btn-sm" disabled={pending} onClick={() => run(() => restoreList(l.id), `${l.name} is back on its board.`)}>Restore</button>}
              {l.canDelete && (confirm === l.id
                ? <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={() => { setConfirm(null); run(() => deleteListForever(l.id), `${l.name} deleted for good, with its cards.`); }}>Delete for good</button>
                : <button type="button" className="btn-text" onClick={() => setConfirm(l.id)}>Delete</button>)}
            </li>
          ))}
          {lists.length === 0 && <li className="arch-empty">No archived lists.</li>}
        </ul>
      )}

      {tab === "boards" && (
        <ul className="arch-list">
          {boards.filter((x) => hit(x.code, x.name)).map((x) => (
            <li key={x.id} className="arch-row">
              <span className="arch-icon"><IconArchive size={18} /></span>
              <span className="arch-text">
                <Link href={`/b/${x.code}`}><b>{x.name}</b></Link>
                <small>{x.code} · closed {fmtAgo(x.closedAt)} · hidden, nothing deleted (finished cards still follow the 15-day rule)</small>
              </span>
              {x.canReopen && <button type="button" className="btn btn-light btn-sm" disabled={pending} onClick={() => run(() => setBoardClosed(x.id, false), `${x.name} reopened.`)}>Reopen</button>}
            </li>
          ))}
          {boards.length === 0 && <li className="arch-empty">No closed boards. To delete a board for good, open it and use Board menu, Delete board (admins).</li>}
        </ul>
      )}
    </div>
  );
}
