"use client";

// "Share board" dialog, like Trello's: add people by name or email, share an
// invite link, and see or change who is on the board. Opens from the Share
// button in the board bar. Everyone can see the member list; managers and
// admins can change it (the database checks every change again).
import { FloatingNode, useDismiss, useFloating, useFloatingNodeId, useInteractions, useTransitionStatus } from "@floating-ui/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  createBoardLink, deleteBoardLink, setBoardLinkRole, shareInviteEmail, shareRemoveMember, shareSetMember,
} from "@/app/(app)/b/share-actions";
import { Avatar } from "@/components/brand";
import { IconLink, IconPeople, IconPlus } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { CopyField } from "@/components/ui/core/copy-field";
import { Dialog } from "@/components/ui/core/dialog";
import { OverlayPortal, POP_OUT, TOP_ONLY, keepPlaced, placementRules } from "@/components/ui/core/floating";
import { Select, type Option } from "@/components/ui/core/select";
import { useMessage } from "./use-message";

type Role = "manager" | "editor" | "client";
export type ShareMember = { id: string; name: string; email: string; role: Role };
export type SharePerson = { id: string; name: string; email: string; isAdmin: boolean };

type Props = {
  boardId: string;
  boardName: string;
  members: ShareMember[];
  people: SharePerson[]; // people who could be added (not on the board yet)
  link: { token: string; role: Role } | null;
  isAdmin: boolean;
  canManage: boolean;
  meId: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "board";

const roleName = (r: Role) => r[0].toUpperCase() + r.slice(1);

export function BoardShare(props: Props) {
  const [open, setOpen] = useState(false);
  // The board menu's "Share" item opens this dialog.
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener("rt:open-share", onOpen);
    return () => window.removeEventListener("rt:open-share", onOpen);
  }, []);
  return (
    <>
      <Button size="md" className="bd-share" icon={<IconPeople size={16} />} aria-label="Share" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>Share</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Share board" className="bd-share-box"><ShareBody {...props} /></Dialog>
    </>
  );
}

function ShareBody({ boardId, boardName, members, people, link, isAdmin, canManage, meId }: Props) {
  const router = useRouter();
  const [say, message] = useMessage();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<SharePerson | null>(null);
  const [role, setRole] = useState<Role>("editor");
  const [invite, setInvite] = useState<{ email: string; code: string } | null>(null);
  const [pending, start] = useTransition();
  const [sharing, setSharing] = useState(false);

  const roleOptions: Option[] = [
    ...(isAdmin ? [{ value: "manager", label: "Manager", hint: "Runs the board, adds people" }] : []),
    { value: "editor", label: "Editor", hint: "Adds and moves cards" },
    { value: "client", label: "Client", hint: "Views only" },
  ];

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, okText: string, after?: () => void) {
    start(async () => {
      const r = await fn();
      say(r.ok, r.ok ? okText : r.error ?? "Something went wrong.");
      if (r.ok) after?.();
      setSharing(false);
      router.refresh();
    });
  }

  function share() {
    setInvite(null);
    if (picked) {
      setSharing(true);
      run(() => shareSetMember(boardId, picked.id, role), `${picked.name || picked.email} added to the board.`, () => { setPicked(null); setQuery(""); });
      return;
    }
    const q = query.trim();
    if (EMAIL_RE.test(q) && isAdmin) {
      setSharing(true);
      start(async () => {
        const r = await shareInviteEmail(boardId, q, "", role);
        if (r.ok) {
          setInvite({ email: r.email, code: r.code });
          setQuery("");
        } else say(false, r.error);
        setSharing(false);
        router.refresh();
      });
      return;
    }
    say(false, isAdmin ? "Pick a person from the list, or type a full email address." : "Pick a person from the list. Only admins can invite new emails.");
  }

  const urlOf = (token: string) => `${window.location.origin}/invite/b/${token}/${slug(boardName)}`;

  return (
    <div className="bd-sh">
      {canManage && (
        <div className="bd-sh-add">
          <PersonField people={people} isAdmin={isAdmin} picked={picked} query={query}
            onQuery={(q) => { setPicked(null); setQuery(q); }} onPick={setPicked} onEnter={share} />
          <Select ariaLabel="Role" value={role} onChange={(v) => setRole(v as Role)} options={roleOptions} />
          <Button kind="primary" loading={sharing} disabled={pending || (!picked && !query.trim())} onClick={share}>Share</Button>
        </div>
      )}

      {invite && (
        <div className="bd-sh-invite">
          <CopyField label={`Invite code for ${invite.email}`} value={invite.code} onCopied={(ok) => say(ok, ok ? "Code copied." : "Could not copy. Select the code and copy it by hand.")}
            help="Send it privately. They sign up at /signup with this email and code, and are added to this board straight away. Shown only now." />
        </div>
      )}

      {canManage && (
        <div className="bd-sh-link">
          <span className="bd-sh-icon" aria-hidden="true"><IconLink size={18} /></span>
          <div>
            <b>{link ? `Anyone with a Rohtrello login and the link can join as ${link.role === "client" ? "a client" : "an editor"}` : "Share this board with a link"}</b>
            {!link && <small>Anyone with a Rohtrello login and the link can join.</small>}
          </div>
          {link ? (
            <Select ariaLabel="Change permissions" value={link.role} size="sm" options={[{ value: "editor", label: "Join as editor" }, { value: "client", label: "Join as client" }]}
              onChange={(v) => run(() => setBoardLinkRole(boardId, v as Role), "Link permissions changed.")} />
          ) : (
            <Button size="sm" disabled={pending} onClick={() => start(async () => {
              const r = await createBoardLink(boardId, "editor");
              if (!r.ok) say(false, r.error);
              else {
                try { await navigator.clipboard.writeText(urlOf(r.token)); say(true, "Link created and copied to clipboard."); }
                catch { say(true, "Link created. Copy it from the field."); }
              }
              router.refresh();
            })}>Create link</Button>
          )}
          {link && (
            <div className="bd-sh-url">
              <CopyField hideLabel label="Invite link" value={urlOf(link.token)} onCopied={(ok) => say(ok, ok ? "Link copied to clipboard." : "Could not copy. Select the link and copy it by hand.")} />
              <Button size="md" risky disabled={pending} onClick={() => run(() => deleteBoardLink(boardId), "Link deleted. The old link stops working.")}>Delete link</Button>
            </div>
          )}
        </div>
      )}

      <section className="bd-sh-people" aria-label="Board members">
        <h3>Board members <span className="bd-count">{members.length}</span></h3>
        {members.length === 0 && <p className="ui-help">Nobody yet. Admins can open every board even without being added.</p>}
        <ul>
          {members.map((m) => {
            const self = m.id === meId;
            const options: Option[] = [
              ...(isAdmin || m.role === "manager" ? [{ value: "manager", label: "Manager", disabled: !isAdmin }] : []),
              { value: "editor", label: "Editor" },
              { value: "client", label: "Client" },
              { value: "__remove", label: "Remove from board", hint: self ? "You leave this board" : undefined },
            ];
            const locked = !canManage || (!isAdmin && m.role === "manager");
            return (
              <li key={m.id}>
                <Avatar name={m.name || m.email} size={32} />
                <div>
                  <b>{m.name || m.email}{self ? " (you)" : ""}</b>
                  <small>{m.email}</small>
                </div>
                {locked ? <span className="ui-tag">{roleName(m.role)}</span> : (
                  <Select ariaLabel={`Role of ${m.name || m.email}`} value={m.role} size="sm" options={options}
                    onChange={(v) => v === "__remove"
                      ? run(() => shareRemoveMember(boardId, m.id), `${m.name || m.email} removed from the board.`)
                      : run(() => shareSetMember(boardId, m.id, v as Role), "Role changed.")} />
                )}
              </li>
            );
          })}
        </ul>
      </section>
      {message}
    </div>
  );
}

/** Name or email, with matching people under it. The keyboard stays in the field: arrows move, Enter picks. */
function PersonField({ people, isAdmin, picked, query, onQuery, onPick, onEnter }: {
  people: SharePerson[]; isAdmin: boolean; picked: SharePerson | null; query: string;
  onQuery: (q: string) => void; onPick: (p: SharePerson) => void; onEnter: () => void;
}) {
  const [wanted, setWanted] = useState(false);
  const [active, setActive] = useState(-1);
  const q = query.trim();
  const matches = useMemo(() => {
    const n = q.toLowerCase();
    return (n ? people.filter((p) => `${p.name} ${p.email}`.toLowerCase().includes(n)) : people).slice(0, 6);
  }, [people, q]);
  const fresh = isAdmin && EMAIL_RE.test(q) && !people.some((p) => p.email === q.toLowerCase());
  const count = matches.length + (fresh ? 1 : 0);
  const open = wanted && !picked && count > 0;

  const nodeId = useFloatingNodeId();
  const { refs, floatingStyles, context, placement } = useFloating<HTMLElement>({
    nodeId, open, onOpenChange: setWanted, placement: "bottom-start", strategy: "fixed", transform: false,
    middleware: placementRules("bottom"), whileElementsMounted: keepPlaced,
  });
  const { isMounted, status } = useTransitionStatus(context, { duration: { open: 0, close: POP_OUT } });
  const { getFloatingProps } = useInteractions([useDismiss(context, { bubbles: TOP_ONLY })]);

  const choose = (i: number) => {
    setWanted(false);
    setActive(-1);
    if (i < matches.length) onPick(matches[i]);
    else onEnter(); // invite the typed email
  };
  const row = (i: number, media: React.ReactNode, name: string, note: string) => (
    <div key={i} id={`share-opt-${i}`} role="option" aria-selected={active === i} className="ui-row" data-plain="" data-active={active === i || undefined} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(i)}>
      <span className="bd-pick-icon">{media}</span>
      <span className="ui-row-text"><span>{name}</span><small>{note}</small></span>
    </div>
  );
  return (
    <>
      <input
        ref={refs.setReference}
        className="ui-input"
        role="combobox" aria-expanded={open} aria-controls="share-people" aria-autocomplete="list" aria-activedescendant={open && active >= 0 ? `share-opt-${active}` : undefined}
        value={picked ? picked.name || picked.email : query}
        placeholder={isAdmin ? "Email address or name" : "Name of someone in the team"}
        aria-label="Email address or name"
        autoComplete="off"
        onChange={(e) => { onQuery(e.target.value); setWanted(true); setActive(-1); }}
        onClick={() => setWanted(true)}
        onBlur={() => setWanted(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) { setWanted(true); return; }
            setActive((cur) => (e.key === "ArrowDown" ? (cur + 1) % count : (cur <= 0 ? count : cur) - 1));
          }
          if (e.key === "Enter") { e.preventDefault(); if (open && active >= 0) choose(active); else { setWanted(false); onEnter(); } }
        }}
      />
      <FloatingNode id={nodeId}>
        {isMounted && (
          <OverlayPortal>
            <div ref={refs.setFloating} className="ui-pop-pos" data-nested="" style={floatingStyles} {...getFloatingProps()}>
              <div className="ui-pop ui-options" data-ui-box="" data-status={status} data-side={placement.split("-")[0]} data-align="start" data-hints="">
                <div className="ui-options-list" data-ui-scroll="" role="listbox" id="share-people" aria-label="People">
                  {matches.map((p, i) => row(i, <Avatar name={p.name || p.email} size={28} />, p.name || p.email, `${p.email}${p.isAdmin ? " · admin" : ""}`))}
                  {fresh && row(matches.length, <IconPlus size={18} />, `Invite ${q}`, "New login with a one-time code")}
                </div>
              </div>
            </div>
          </OverlayPortal>
        )}
      </FloatingNode>
    </>
  );
}
