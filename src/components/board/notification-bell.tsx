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
import { Button } from "@/components/ui/core/button";
import { IconButton } from "@/components/ui/core/icon-button";
import { Popover } from "@/components/ui/core/popover";
import { Tabs } from "@/components/ui/core/tabs";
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
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState<Notice[] | null>(null);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [bump, setBump] = useState(false);
  const openRef = useRef(false);
  openRef.current = open;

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
    <Popover title="Notifications" size="lg" align="end" flush className="bd-notes" open={open} onOpenChange={(next) => { setOpen(next); if (next) void reload(); }}
      trigger={
        <IconButton size="md" className="bd-bell" data-bump={bump || undefined}
          label={unread ? `Notifications, ${unread} unread` : "Notifications"}
          icon={<>
            <IconBell size={18} />
            {unread > 0 && <span className="bd-badge"><CountUp value={Math.min(unread, 100)} duration={400} format={(n) => (n > 99 ? "99+" : String(n))} /></span>}
          </>} />
      }>
      <div className="bd-notes-tools">
        <Tabs size="sm" full label="Which notifications" value={tab} onChange={(v) => setTab(v as "all" | "unread")}
          items={[{ value: "all", label: "All" }, { value: "unread", label: "Unread", count: unread || undefined }]} />
        {/* both act instantly (the list updates at once), so no spinner: they only grey out because nothing is left to do */}
        <div data-no-loader="">
          <Button size="sm" disabled={!unread} onClick={() => {
            setItems((cur) => cur?.map((x) => ({ ...x, read: true })) ?? cur);
            setUnread(0);
            void markRead("all");
          }}>Mark all as read</Button>
          <Button size="sm" disabled={!anyRead} onClick={() => {
            setItems((cur) => cur?.filter((x) => !x.read) ?? cur);
            void deleteNotice("read");
          }}>Clear read</Button>
        </div>
      </div>
      {items === null ? (
        <div className="bd-notes-wait"><SkeletonRows rows={4} avatar label="Loading notifications" /></div>
      ) : shown.length === 0 ? (
        <div className="bd-notes-none">
          <IconBell size={20} />
          <p>{tab === "unread" ? "No unread notifications." : "Nothing yet. You will hear here when someone adds you to a card, comments on your cards or assigns you a checklist item."}</p>
        </div>
      ) : (
        <ul className="bd-notes-list">
          {shown.map((n) => {
            const cardHref = (n.kind === "dub_ready" || n.kind === "dub_failed") && n.code ? `/b/${n.code}?dubbing=1` : n.code && n.number ? `/b/${n.code}?card=${n.number}` : n.code ? `/b/${n.code}` : null;
            const failed = n.kind === "automation_failed" || n.kind === "dub_failed";
            return (
              <li key={n.id} data-unread={!n.read || undefined}>
                <span className="bd-notes-who" aria-hidden="true">
                  {n.kind === "due_soon" || failed
                    ? <span className="bd-notes-sys">{failed ? <IconBolt size={18} /> : <IconClock size={18} />}</span>
                    : <Avatar name={n.actor ?? "?"} size={32} />}
                </span>
                <div className="bd-notes-body">
                  <p>{sentence(n)}</p>
                  {cardHref && (n.title || n.code) && (
                    <Link href={cardHref} className="bd-notes-card" onClick={() => { if (!n.read) read(n, true); setOpen(false); }}>
                      {n.number ? <span className="bd-code">{n.code}-{pad(n.number)}</span> : null}
                      <span>{n.title || n.board}</span>
                    </Link>
                  )}
                  {n.kind === "comment" && n.extra && <p className="bd-notes-quote">{n.extra}</p>}
                  {n.kind === "checklist_assign" && n.extra && <p className="bd-notes-quote"><IconCheck size={14} /> {n.extra}</p>}
                  {failed && n.extra && <p className="bd-notes-quote" data-tone="bad"><IconAlert size={14} /> {n.extra}</p>}
                  {n.kind === "due_soon" && n.due && <small>Due {fmtDateTime(n.due)}</small>}
                  <time dateTime={n.at} title={fmtDateTime(n.at)}>{fmtAgo(n.at)}</time>
                </div>
                <span className="bd-notes-acts">
                  <IconButton label={n.read ? "Mark as unread" : "Mark as read"} icon={<i className="bd-notes-dot" />} onClick={() => read(n, !n.read)} />
                  <IconButton label="Delete notification" icon={<IconClose size={16} />} onClick={() => remove(n)} />
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Popover>
  );
}
