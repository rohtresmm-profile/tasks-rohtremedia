"use client";

// The people on a board, as overlapping avatars next to Share (like Trello).
// Built from board_members, so anyone added later (Share, invite link, Admin
// panel) shows up on its own. Managers and admins carry a small badge.
// Clicking an avatar opens that person's profile card: name, email, role on
// this board, their recent activity on this board, and (for admins) a link
// to manage them in the Admin panel.
import Link from "next/link";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { useState } from "react";
import { loadActivity, type BoardActivity } from "@/app/(app)/b/menu-actions";
import { Avatar } from "@/components/brand";
import { IconBack, IconCheck, IconChevron, IconClock, IconClose, IconCopy, IconShield, IconUser } from "@/components/icons";
import { Popover } from "@/components/ui/popover";
import { fmtDateTime } from "@/lib/format";
import { Sentence } from "./comments-panel";

export type BoardPerson = { id: string; name: string; email: string; role: "admin" | "manager" | "editor" | "client" };

const ORDER = ["admin", "manager", "editor", "client"];
const ROLE = { admin: "Admin", manager: "Manager", editor: "Editor", client: "Client" } as const;
const ROLE_NOTE = {
  admin: "Sees and manages every board in Rohtrello.",
  manager: "Manages this board: lists, people and deleting.",
  editor: "Works on the cards of this board.",
  client: "Can view this board.",
} as const;
const SHOW = 5;

export function BoardAvatars({ people, meId, boardId, code, isAdmin }: {
  people: BoardPerson[]; meId: string; boardId: string; code: string; isAdmin: boolean;
}) {
  const [open, setOpen] = useState<{ person: BoardPerson; el: HTMLElement } | null>(null);
  if (people.length === 0) return null;
  const sorted = [...people].sort((a, b) =>
    Number(b.id === meId) - Number(a.id === meId) || ORDER.indexOf(a.role) - ORDER.indexOf(b.role) || a.name.localeCompare(b.name));
  const shown = sorted.slice(0, SHOW);
  const rest = sorted.slice(SHOW);
  const toggle = (p: BoardPerson, el: HTMLElement) => setOpen((cur) => (cur?.person.id === p.id ? null : { person: p, el }));

  return (
    <div className="bp-stack" aria-label={`${people.length} ${people.length === 1 ? "person" : "people"} on this board`} role="group">
      {shown.map((p, i) => (
        <button key={p.id} type="button" className={`bp-person${open?.person.id === p.id ? " is-open" : ""}`} style={{ zIndex: SHOW - i }}
          title={`${p.name}${p.id === meId ? " (you)" : ""} · ${ROLE[p.role]}`} aria-haspopup="dialog" aria-expanded={open?.person.id === p.id}
          onClick={(e) => toggle(p, e.currentTarget)}>
          <Avatar name={p.name} size={30} />
          {(p.role === "admin" || p.role === "manager") && (
            <span className={`bp-badge bp-${p.role}`} aria-hidden="true"><IconShield size={9} /></span>
          )}
        </button>
      ))}
      {rest.length > 0 && (
        <button type="button" className="bp-more" title={rest.map((p) => `${p.name} · ${ROLE[p.role]}`).join("\n")}
          onClick={(e) => toggle(rest[0], e.currentTarget)}>+{rest.length}</button>
      )}
      {open && (
        <Popover anchor={open.el} onClose={() => setOpen(null)} width={330} align="end" className="pp-pop">
          <Profile key={open.person.id} person={open.person} isMe={open.person.id === meId} boardId={boardId} code={code} isAdmin={isAdmin}
            others={rest.length > 0 && rest.some((r) => r.id === open.person.id) ? rest : []}
            onPick={(p) => setOpen({ person: p, el: open.el })} onClose={() => setOpen(null)} />
        </Popover>
      )}
    </div>
  );
}

function Profile({ person, isMe, boardId, code, isAdmin, others, onPick, onClose }: {
  person: BoardPerson; isMe: boolean; boardId: string; code: string; isAdmin: boolean;
  others: BoardPerson[]; onPick: (p: BoardPerson) => void; onClose: () => void;
}) {
  const [view, setView] = useState<"card" | "activity">("card");
  const [rows, setRows] = useState<BoardActivity[] | null>(null);
  const [copied, setCopied] = useState(false);

  const showActivity = () => {
    setView("activity");
    if (!rows) void loadActivity(boardId, person.id).then(setRows);
  };

  return (
    <div className="pp">
      <header className="pp-head">
        <span className="pp-avatar"><Avatar name={person.name} size={56} /></span>
        <div className="pp-names">
          <b title={person.name}>{person.name}</b>
          <span title={person.email}>{person.email}</span>
          <span className="pp-tags">
            <span className={`pp-pill pp-pill-${person.role}`}>{(person.role === "admin" || person.role === "manager") && <IconShield size={11} />}{ROLE[person.role]}</span>
            {isMe && <span className="pp-you">You</span>}
          </span>
        </div>
        <button type="button" className="icon-btn pp-x" aria-label="Close" onClick={onClose}><IconClose size={15} /></button>
      </header>
      {view === "card" && <p className="pp-role">{ROLE_NOTE[person.role]}</p>}

      {view === "card" ? (
        <div className="pp-actions">
          <button type="button" className="pp-row" onClick={showActivity}>
            <span className="pp-ico"><IconClock size={15} /></span>
            <span className="pp-label">View {isMe ? "your" : `${person.name.split(" ")[0]}'s`} board activity</span><IconChevron size={15} />
          </button>
          <button type="button" className="pp-row" onClick={() => {
            void navigator.clipboard?.writeText(person.email).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
          }}>
            <span className={`pp-ico${copied ? " is-done" : ""}`}>{copied ? <IconCheck size={15} /> : <IconCopy size={15} />}</span>
            <span className="pp-label">{copied ? "Email copied" : "Copy email"}</span>
          </button>
          {isAdmin && (
            <Link href={`/admin/users/${person.id}`} className="pp-row" onClick={onClose}>
              <span className="pp-ico"><IconUser size={15} /></span>
              <span className="pp-label">Manage in Admin panel</span><IconChevron size={15} />
            </Link>
          )}
          {others.length > 1 && (
            <div className="pp-others">
              <p>More people on this board</p>
              <div>{others.filter((o) => o.id !== person.id).map((o) => (
                <button key={o.id} type="button" title={o.name} onClick={() => onPick(o)}><Avatar name={o.name} size={26} /></button>
              ))}</div>
            </div>
          )}
        </div>
      ) : (
        <div className="pp-activity">
          <div className="pp-act-head">
            <button type="button" className="icon-btn pp-back" aria-label="Back to profile" title="Back to profile" onClick={() => setView("card")}><IconBack size={16} /></button>
            <b>{isMe ? "Your activity" : `${person.name.split(" ")[0]}'s activity`}</b>
            {rows && rows.length > 0 && <span className="pp-act-count">{rows.length}{rows.length === 60 ? "+" : ""}</span>}
          </div>
          {!rows ? <SkeletonRows rows={3} avatar label="Loading activity" /> : rows.length === 0 ? (
            <p className="pp-act-empty">{isMe ? "You have" : `${person.name} has`} not done anything on this board yet.</p>
          ) : (
            <ol className="pp-act-list">
              {rows.map((r) => (
                <li key={r.id}>
                  <span className="pp-act-dot" aria-hidden="true" />
                  <div className="pp-act-text">
                    {r.parts
                      ? <p><Sentence parts={r.parts} /></p>
                      : <p>{r.text}{r.cardNumber ? <> · <a href={`/b/${code}?card=${r.cardNumber}`}>{code}-{String(r.cardNumber).padStart(3, "0")}</a></> : null}</p>}
                    <time dateTime={r.at} title={fmtDateTime(r.at)}>{r.when}</time>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
