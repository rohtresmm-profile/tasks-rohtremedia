"use client";

// The notification centre: a bell in the board bar with the unread count,
// and a panel listing your notifications (added to a card, comments on your
// cards, checklist items assigned to you, added to a board, cards due within
// 24 hours, rules that could not run). New ones arrive live.
import Link from "next/link";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { CountUp } from "@/components/ui/count-up";
import { useCallback, useEffect, useRef, useState } from "react";
import { deleteNotice, loadNotices, markRead, unreadCount, type Notice } from "@/app/(app)/notification-actions";
import { Avatar } from "@/components/brand";
import { IconAlert, IconBell, IconBolt, IconCheck, IconClock, IconClose } from "@/components/icons";
import { Popover } from "@/components/ui/popover";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";

const pad = (n: number) => String(n).padStart(3, "0");

function sentence(n: Notice): string {
  const who = n.actor ?? "Someone";
  switch (n.kind) {
    case "card_member": return `${who} added you to a card`;
    case "comment": return `${who} commented on a card you are on`;
    case "checklist_assign": return `${who} assigned you a checklist item`;
    case "board_member": return `${who} added you to the board ${n.board}${n.extra ? ` as ${n.extra}` : ""}`;
    case "due_soon": return "A card you are on is due within 24 hours";
    case "automation_failed": return "One of your board rules could not run";
    case "dub_ready": return `Your ${n.lang || ""} dub is ready`.replace("  ", " ");
    case "dub_failed": return `Your ${n.lang || ""} dub could not be made`.replace("  ", " ");
  }
}

export function NotificationBell({ meId, initialUnread }: { meId: string; initialUnread: number }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState<Notice[] | null>(null);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [bump, setBump] = useState(false);
  const openRef = useRef(false);
  openRef.current = Boolean(anchor);

  const reload = useCallback(async () => {
    const r = await loadNotices();
    setItems(r.items);
    setUnread(r.unread);
  }, []);

  // live: a new notification bumps the bell (and refreshes the open panel)
  useEffect(() => {
    const supabase = supabaseBrowser();
    const channel = supabase
      .channel(`notices-${meId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${meId}` }, () => {
        setBump(true);
        window.setTimeout(() => setBump(false), 900);
        if (openRef.current) void reload();
        else void unreadCount().then(setUnread);
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [meId, reload]);

  const open = (el: HTMLElement) => {
    if (anchor) { setAnchor(null); return; }
    setAnchor(el);
    void reload();
  };

  const read = (n: Notice, value: boolean) => {
    setItems((cur) => cur?.map((x) => (x.id === n.id ? { ...x, read: value } : x)) ?? cur);
    setUnread((u) => Math.max(0, u + (value ? -1 : 1)));
    void markRead([n.id], value);
  };
  const remove = (n: Notice) => {
    setItems((cur) => cur?.filter((x) => x.id !== n.id) ?? cur);
    if (!n.read) setUnread((u) => Math.max(0, u - 1));
    void deleteNotice(n.id);
  };

  const shown = (items ?? []).filter((n) => tab === "all" || !n.read);
  const anyRead = (items ?? []).some((n) => n.read);

  return (
    <>
      <button type="button" className={`bar-btn bar-btn-icon bar-btn-x nb-btn${anchor ? " is-open" : ""}${bump ? " is-bump" : ""}`}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} aria-haspopup="dialog" aria-expanded={Boolean(anchor)}
        onClick={(e) => open(e.currentTarget)}>
        <IconBell size={17} />
        <span className="xb" aria-hidden="true">Notifications</span>
        {unread > 0 && <span className="nb-badge"><CountUp value={Math.min(unread, 100)} duration={400} format={(n) => (n > 99 ? "99+" : String(n))} /></span>}
      </button>
      {anchor && (
        <Popover anchor={anchor} onClose={() => setAnchor(null)} width={400} align="end" className="nb-pop">
          <div className="nb">
            <header className="nb-head">
              <b>Notifications</b>
              <div className="seg nb-seg" role="tablist">
                <button type="button" role="tab" aria-selected={tab === "all"} className={tab === "all" ? "is-on" : ""} onClick={() => setTab("all")}>All</button>
                <button type="button" role="tab" aria-selected={tab === "unread"} className={tab === "unread" ? "is-on" : ""} onClick={() => setTab("unread")}>
                  Unread{unread ? ` (${unread})` : ""}
                </button>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setAnchor(null)}><IconClose size={15} /></button>
            </header>
            {/* both act instantly (the list updates at once), so no spinner: they only grey out because nothing is left to do */}
            <div className="nb-tools" data-no-loader>
              <button type="button" className="btn btn-light btn-sm" disabled={!unread} onClick={() => {
                setItems((cur) => cur?.map((x) => ({ ...x, read: true })) ?? cur);
                setUnread(0);
                void markRead("all");
              }}>Mark all as read</button>
              <button type="button" className="btn btn-light btn-sm nb-clear" disabled={!anyRead} onClick={() => {
                setItems((cur) => cur?.filter((x) => !x.read) ?? cur);
                void deleteNotice("read");
              }}>Clear read</button>
            </div>
            {items === null ? (
              <SkeletonRows rows={4} avatar label="Loading notifications" />
            ) : shown.length === 0 ? (
              <div className="nb-empty">
                <span className="nb-empty-icon" aria-hidden="true"><IconBell size={22} /></span>
                <p>{tab === "unread" ? "No unread notifications." : "Nothing yet. You will hear here when someone adds you to a card, comments on your cards or assigns you a checklist item."}</p>
              </div>
            ) : (
              <ul className="nb-list">
                {shown.map((n) => {
                  const cardHref = (n.kind === "dub_ready" || n.kind === "dub_failed") && n.code ? `/b/${n.code}/dubbing` : n.code && n.number ? `/b/${n.code}?card=${n.number}` : n.code ? `/b/${n.code}` : null;
                  return (
                    <li key={n.id} className={`nb-item${n.read ? "" : " is-unread"}`}>
                      <span className="nb-who" aria-hidden="true">
                        {n.kind === "due_soon" ? <span className="nb-sys nb-sys-due"><IconClock size={16} /></span>
                          : n.kind === "automation_failed" || n.kind === "dub_failed" ? <span className="nb-sys nb-sys-bad"><IconBolt size={16} /></span>
                          : <Avatar name={n.actor ?? "?"} size={34} />}
                      </span>
                      <div className="nb-body">
                        <p className="nb-text">{sentence(n)}</p>
                        {cardHref && (n.title || n.code) && (
                          <Link href={cardHref} className="nb-card" onClick={() => { if (!n.read) read(n, true); setAnchor(null); }}>
                            {n.number ? <span className="nb-code">{n.code}-{pad(n.number)}</span> : null}
                            <span className="nb-title">{n.title || n.board}</span>
                          </Link>
                        )}
                        {n.kind === "comment" && n.extra && <p className="nb-quote">{n.extra}</p>}
                        {n.kind === "checklist_assign" && n.extra && <p className="nb-quote"><IconCheck size={12} /> {n.extra}</p>}
                        {(n.kind === "automation_failed" || n.kind === "dub_failed") && n.extra && <p className="nb-quote nb-quote-bad"><IconAlert size={12} /> {n.extra}</p>}
                        {n.kind === "due_soon" && n.due && <p className="nb-meta">Due {fmtDateTime(n.due)}</p>}
                        <time className="nb-meta" dateTime={n.at} title={fmtDateTime(n.at)}>{fmtAgo(n.at)}</time>
                      </div>
                      <span className="nb-acts">
                        <button type="button" className="nb-dot-btn" title={n.read ? "Mark as unread" : "Mark as read"} aria-label={n.read ? "Mark as unread" : "Mark as read"}
                          onClick={() => read(n, !n.read)}><i /></button>
                        <button type="button" className="icon-btn nb-del" title="Delete" aria-label="Delete notification" onClick={() => remove(n)}><IconClose size={13} /></button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Popover>
      )}
    </>
  );
}
