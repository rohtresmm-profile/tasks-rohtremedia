"use client";

// Phase 4.7C: "Comments and activity", the right-hand column of a card.
//  - Comment box: plain text, links become links. Ctrl or Cmd + Enter saves.
//  - Feed, newest first. "Show details" shows every logged change (labels,
//    fields, checklist items, links, completed, moved, ...) between the
//    comments; "Hide details" shows the comments only, like Trello. Details
//    are shown until you hide them; the choice is kept per browser.
//  - Each entry: avatar, name in bold, what happened (with links), and a
//    time that reads "just now" / "4 minutes ago" and shows the exact date and
//    time on hover; it links to the entry.
//  - Your own comments: Edit and Delete. Managers can delete any comment.
//  - Updates live while the card is open.
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addComment, deleteComment, editComment } from "@/app/(app)/b/comment-actions";
import { Avatar } from "@/components/brand";
import { IconComment } from "@/components/icons";
import { activityParts, COMMENT_MAX, relTime, type Part } from "@/lib/activity";
import { fmtDateTime } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";
import { LinkedText } from "./linked-text";

export type FeedItem =
  | { kind: "comment"; id: string; at: string; who: string; authorId: string | null; body: string; editedAt: string | null }
  | { kind: "activity"; id: string; at: string; who: string; action: string; data: unknown };

const DETAILS_KEY = "rt-feed-details";
const THIS_CARD: Part = "this card";

export function CommentsPanel({ cardId, cardNumber, boardCode, feed, meId, canComment, canModerate }: {
  cardId: string; cardNumber: number; boardCode: string; feed: FeedItem[]; meId: string; canComment: boolean; canModerate: boolean;
}) {
  const router = useRouter();
  const [details, setDetails] = useState(true);
  useEffect(() => { try { setDetails(localStorage.getItem(DETAILS_KEY) !== "0"); } catch { /* private mode */ } }, []);
  const toggleDetails = () => {
    setDetails((cur) => {
      const next = !cur;
      try { localStorage.setItem(DETAILS_KEY, next ? "1" : "0"); } catch { /* private mode */ }
      return next;
    });
  };

  // Relative times stay fresh.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);

  // Live: new comments or activity on this card refresh the panel.
  useEffect(() => {
    const supabase = supabaseBrowser();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(timer); timer = setTimeout(() => router.refresh(), 300); };
    const channel = supabase
      .channel(`card-feed-${cardId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "comments", filter: `card_id=eq.${cardId}` }, soon)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "activity", filter: `card_id=eq.${cardId}` }, soon)
      .subscribe();
    return () => { clearTimeout(timer); supabase.removeChannel(channel); };
  }, [cardId, router]);

  // Hide details = comments only; Show details = comments and every change.
  const changes = feed.filter((f) => f.kind === "activity" && f.action !== "card.comment").length;
  const shown = feed.filter((f) => f.kind === "comment" || (details && f.action !== "card.comment"));
  const hidden = details ? 0 : changes;

  return (
    <section className="feed" aria-labelledby="feed-title">
      <header className="feed-head">
        <IconComment size={18} />
        <h3 id="feed-title">Comments and activity</h3>
        {/* both labels share one grid cell, so the button keeps the width of the longer one and never moves */}
        <button type="button" className="btn btn-light btn-sm feed-toggle" aria-pressed={details} onClick={toggleDetails} data-no-loader>
          <span className={details ? "" : "is-hidden"} aria-hidden={!details}>Hide details</span>
          <span className={details ? "is-hidden" : ""} aria-hidden={details}>Show details</span>
        </button>
      </header>

      {canComment ? <NewComment cardId={cardId} /> : <p className="muted-sm feed-note">Managers and editors can comment on this board.</p>}

      <ol className="feed-list">
        {shown.map((f) => (
          f.kind === "comment"
            ? <CommentEntry key={`c-${f.id}`} item={f} now={now} href={`/b/${boardCode}?card=${cardNumber}#c-${f.id}`} mine={f.authorId === meId} canDelete={f.authorId === meId || canModerate} />
            : (
              <li key={`a-${f.id}`} id={`a-${f.id}`} className="feed-item is-activity">
                <Avatar name={f.who} size={30} />
                <div className="feed-body">
                  <p className="feed-line"><b>{f.who}</b> <Sentence parts={activityParts(f.action, f.data, THIS_CARD, boardCode)} /></p>
                  <Stamp at={f.at} now={now} href={`/b/${boardCode}?card=${cardNumber}#a-${f.id}`} />
                </div>
              </li>
            )
        ))}
      </ol>
      {shown.length === 0 && <p className="muted-sm">{hidden > 0 ? "No comments yet." : "No comments or activity yet."}</p>}
      {!details && hidden > 0 && (
        <button type="button" className="btn-text btn-text-plain feed-more" onClick={toggleDetails}>
          {hidden} change{hidden === 1 ? " is" : "s are"} hidden. Show details
        </button>
      )}
      <p className="feed-note muted-sm">Comments and activity are deleted together with the card when it expires.</p>
    </section>
  );
}

export function Sentence({ parts }: { parts: Part[] }) {
  return (
    <>
      {parts.map((p, i) => (typeof p === "string"
        ? <span key={i}>{p}</span>
        : <Link key={i} href={p.href} scroll={false} className="feed-link">{p.text}</Link>))}
    </>
  );
}

function Stamp({ at, now, href, edited }: { at: string; now: number; href: string; edited?: string | null }) {
  return (
    <span className="feed-time">
      <a href={href} title={fmtDateTime(at)}><time dateTime={at} suppressHydrationWarning>{relTime(at, now)}</time></a>
      {edited && <span title={`Edited ${fmtDateTime(edited)}`}> (edited)</span>}
    </span>
  );
}

// ---------------------------------------------------------------- new comment
function NewComment({ cardId }: { cardId: string }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const box = useRef<HTMLTextAreaElement>(null);
  const save = () => {
    if (!v.trim()) return;
    setErr("");
    start(async () => {
      const r = await addComment(cardId, v);
      if (!r.ok) { setErr(r.error); return; }
      setV(""); setOpen(false);
    });
  };
  if (!open) {
    return <button type="button" className="feed-box is-closed" onClick={() => { setOpen(true); requestAnimationFrame(() => box.current?.focus()); }}>Write a comment…</button>;
  }
  return (
    <div className="feed-new">
      <textarea
        ref={box}
        className="feed-box"
        rows={3}
        value={v}
        maxLength={COMMENT_MAX}
        placeholder="Write a comment…"
        aria-label="Write a comment"
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); }
          if (e.key === "Escape" && !v.trim()) { e.stopPropagation(); setOpen(false); }
        }}
      />
      {err && <p className="field-msg">{err}</p>}
      <div className="feed-actions">
        <button type="button" className="btn btn-primary btn-sm" disabled={pending || !v.trim()} onClick={save}>Save</button>
        <button type="button" className="btn btn-light btn-sm" onClick={() => { setV(""); setOpen(false); setErr(""); }}>Cancel</button>
        {v.length > COMMENT_MAX - 200 && <span className="muted-sm">{COMMENT_MAX - v.length} left</span>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- a comment
function CommentEntry({ item, now, href, mine, canDelete }: {
  item: Extract<FeedItem, { kind: "comment" }>; now: number; href: string; mine: boolean; canDelete: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [v, setV] = useState(item.body);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => setV(item.body), [item.body]);

  const save = () => start(async () => {
    const r = await editComment(item.id, v);
    if (!r.ok) { setErr(r.error); return; }
    setErr(""); setEditing(false);
  });
  const remove = () => start(async () => {
    const r = await deleteComment(item.id);
    if (!r.ok) { setErr(r.error); setAsking(false); }
  });

  return (
    <li id={`c-${item.id}`} className="feed-item is-comment">
      <Avatar name={item.who} size={30} />
      <div className="feed-body">
        <p className="feed-line"><b>{item.who}</b> <Stamp at={item.at} now={now} href={href} edited={item.editedAt} /></p>
        {editing ? (
          <>
            <textarea className="feed-box" rows={3} value={v} maxLength={COMMENT_MAX} aria-label="Edit comment" autoFocus
              onChange={(e) => setV(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); }
                if (e.key === "Escape") { e.stopPropagation(); setEditing(false); setV(item.body); }
              }} />
            <div className="feed-actions">
              <button type="button" className="btn btn-primary btn-sm" disabled={pending || !v.trim()} onClick={save}>Save</button>
              <button type="button" className="btn-text btn-text-plain" onClick={() => { setEditing(false); setV(item.body); setErr(""); }}>Cancel</button>
            </div>
          </>
        ) : (
          <div className="feed-bubble"><LinkedText text={item.body} /></div>
        )}
        {err && <p className="field-msg">{err}</p>}
        {!editing && (mine || canDelete) && (
          asking ? (
            <p className="feed-tools" role="group" aria-label="Delete this comment?">
              <span>Delete this comment? It cannot be undone.</span>
              <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={remove}>Delete</button>
              <button type="button" className="btn-text btn-text-plain" onClick={() => setAsking(false)}>Cancel</button>
            </p>
          ) : (
            <p className="feed-tools">
              {mine && <button type="button" className="btn-text btn-text-plain" onClick={() => setEditing(true)}>Edit</button>}
              {canDelete && <button type="button" className="btn-text btn-text-plain" onClick={() => setAsking(true)}>Delete</button>}
            </p>
          )
        )}
      </div>
    </li>
  );
}
