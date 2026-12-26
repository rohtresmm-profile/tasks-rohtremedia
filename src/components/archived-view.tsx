"use client";

// The Archived page: tabs for cards, lists and closed boards, each with when
// it was archived, when the 15-day rule deletes it, and Restore / Delete.
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { setCardArchived } from "@/app/(app)/b/actions";
import { deleteCardForever, deleteListForever, restoreList, setBoardClosed } from "@/app/(app)/b/menu-actions";
import { Ask } from "@/components/board/card-parts";
import { useMessage } from "@/components/board/use-message";
import { IconArchive, IconBoards, IconListView } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { SearchField } from "@/components/ui/core/search-field";
import { TabPanel, Tabs } from "@/components/ui/core/tabs";
import { daysLeft } from "@/lib/expiry";
import { fmtAgo, fmtDateTime } from "@/lib/format";

export type ArchivedCard = { id: string; code: string; number: number; title: string; boardCode: string; boardName: string; archivedAt: string; expiresAt: string | null; canRestore: boolean; canDelete: boolean };
export type ArchivedList = { id: string; name: string; boardCode: string; boardName: string; archivedAt: string; expiresAt: string; canRestore: boolean; canDelete: boolean };
export type ArchivedBoard = { id: string; code: string; name: string; closedAt: string; canReopen: boolean };

const left = (iso: string) => { const n = Math.max(0, daysLeft(iso)); return n === 0 ? "today" : `in ${n} day${n === 1 ? "" : "s"}`; };

type Tab = "cards" | "lists" | "boards";
type Item = {
  id: string; href: string; title: string; meta: string; icon: React.ReactNode;
  /** When the 15-day rule deletes it. */
  gone?: { at: string; text: string };
  back?: { label: string; run: () => void };
  remove?: { ask: string; run: () => void };
};

export function ArchivedView({ cards, lists, boards }: { cards: ArchivedCard[]; lists: ArchivedList[]; boards: ArchivedBoard[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("cards");
  const [q, setQ] = useState("");
  const [say, message] = useMessage();
  const [confirm, setConfirm] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, text: string) => start(async () => {
    const r = await fn();
    say(r.ok, r.ok ? text : r.error ?? "Something went wrong.");
    router.refresh();
  });
  const needle = q.trim().toLowerCase();
  const hit = (...xs: string[]) => !needle || xs.join(" ").toLowerCase().includes(needle);

  const rows: Record<Tab, Item[]> = {
    cards: cards.filter((c) => hit(c.code, c.title, c.boardName)).map((c) => ({
      id: c.id, href: `/b/${c.boardCode}?card=${c.number}`, title: c.title, icon: <IconArchive size={18} />,
      meta: `${c.code} · ${c.boardName} · archived ${fmtAgo(c.archivedAt)}`,
      gone: c.expiresAt ? { at: c.expiresAt, text: `Deleted ${left(c.expiresAt)}` } : undefined,
      back: c.canRestore ? { label: "Restore", run: () => run(() => setCardArchived(c.id, false), `${c.code} is back on its board.`) } : undefined,
      remove: c.canDelete ? {
        ask: "Delete this card, its activity and its files from the database and storage? This cannot be undone.",
        run: () => run(() => deleteCardForever(c.id), `${c.code} deleted for good.`),
      } : undefined,
    })),
    lists: lists.filter((l) => hit(l.name, l.boardName)).map((l) => ({
      id: l.id, href: `/b/${l.boardCode}`, title: l.name, icon: <IconListView size={18} />,
      meta: `List on ${l.boardName} · archived ${fmtAgo(l.archivedAt)}`,
      gone: { at: l.expiresAt, text: `Deleted with its cards ${left(l.expiresAt)}` },
      back: l.canRestore ? { label: "Restore", run: () => run(() => restoreList(l.id), `${l.name} is back on its board.`) } : undefined,
      remove: l.canDelete ? {
        ask: "Delete this list and every card in it, with their activity and files, from the database and storage? This cannot be undone.",
        run: () => run(() => deleteListForever(l.id), `${l.name} deleted for good, with its cards.`),
      } : undefined,
    })),
    boards: boards.filter((x) => hit(x.code, x.name)).map((x) => ({
      id: x.id, href: `/b/${x.code}`, title: x.name, icon: <IconBoards size={18} />,
      meta: `${x.code} · closed ${fmtAgo(x.closedAt)} · hidden, nothing deleted (finished cards still follow the 15-day rule)`,
      back: x.canReopen ? { label: "Reopen", run: () => run(() => setBoardClosed(x.id, false), `${x.name} reopened.`) } : undefined,
    })),
  };
  const total = { cards: cards.length, lists: lists.length, boards: boards.length }[tab];
  const none = {
    cards: "No archived cards.",
    lists: "No archived lists.",
    boards: "No closed boards. To delete a board for good, open it and use Board menu, Delete board (admins).",
  }[tab];

  return (
    <>
      <div className="pg-bar">
        <Tabs id="archived" label="Archived" value={tab} onChange={(v) => { setTab(v as Tab); setConfirm(null); }} items={[
          { value: "cards", label: "Cards", count: cards.length },
          { value: "lists", label: "Lists", count: lists.length },
          { value: "boards", label: "Closed boards", count: boards.length },
        ]} />
        <SearchField label="Search archived items" placeholder="Search archived" value={q} onChange={setQ} />
      </div>
      <TabPanel key={tab} tabs="archived" value={tab} className="pg-swap">
        {rows[tab].length === 0 ? (
          <p className="pg-none">{total === 0 ? none : `Nothing here matches “${q.trim()}”. Try another word.`}</p>
        ) : (
          <ul className="pg-list">
            {rows[tab].map((r) => (
              <li key={r.id} className="pg-item">
                <span className="pg-item-icon" aria-hidden="true">{r.icon}</span>
                <span className="pg-item-text">
                  <Link href={r.href} title={r.title}>{r.title}</Link>
                  <small suppressHydrationWarning>{r.meta}</small>
                </span>
                <span className="pg-item-end">
                  {r.gone && <span suppressHydrationWarning className="ui-tag" data-tone={daysLeft(r.gone.at) <= 3 ? "bad" : undefined} title={fmtDateTime(r.gone.at)}>{r.gone.text}</span>}
                  {r.remove && confirm !== r.id && <Button size="sm" risky disabled={pending} onClick={() => setConfirm(r.id)}>Delete</Button>}
                  {r.back && confirm !== r.id && <Button size="sm" disabled={pending} onClick={r.back.run}>{r.back.label}</Button>}
                </span>
                {r.remove && confirm === r.id && (
                  <Ask yes="Delete for good" busy={pending} onNo={() => setConfirm(null)} onYes={() => { setConfirm(null); r.remove?.run(); }}>{r.remove.ask}</Ask>
                )}
              </li>
            ))}
          </ul>
        )}
      </TabPanel>
      {message}
    </>
  );
}
