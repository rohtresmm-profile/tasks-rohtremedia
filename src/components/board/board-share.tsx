"use client";

// "Share board" dialog, like Trello's: add people by name or email, share an
// invite link, and see or change who is on the board. Opens from the Share
// button in the board bar. Everyone can see the member list; managers and
// admins can change it (the database checks every change again).
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import {
  createBoardLink, deleteBoardLink, setBoardLinkRole, shareInviteEmail, shareRemoveMember, shareSetMember,
} from "@/app/(app)/b/share-actions";
import { Avatar } from "@/components/brand";
import { IconCheck, IconClose, IconLink, IconPeople } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { Select, type Option } from "@/components/ui/select";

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

export function BoardShare({ boardId, boardName, members, people, link, isAdmin, canManage, meId }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<SharePerson | null>(null);
  const [role, setRole] = useState<Role>("editor");
  const [suggest, setSuggest] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);
  const [invite, setInvite] = useState<{ email: string; code: string } | null>(null);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const roleOptions: Option[] = [
    ...(isAdmin ? [{ value: "manager", label: "Manager", hint: "Runs the board, adds people" }] : []),
    { value: "editor", label: "Editor", hint: "Adds and moves cards" },
    { value: "client", label: "Client", hint: "Views only" },
  ];
  const linkRoleOptions: Option[] = [
    { value: "editor", label: "Join as editor" },
    { value: "client", label: "Join as client" },
  ];

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return people.slice(0, 6);
    return people.filter((p) => `${p.name} ${p.email}`.toLowerCase().includes(q)).slice(0, 6);
  }, [people, query]);

  // The board menu's "Share" item opens this dialog.
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener("rt:open-share", onOpen);
    return () => window.removeEventListener("rt:open-share", onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".rt-options")) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, okText: string, after?: () => void) {
    start(async () => {
      const r = await fn();
      if (!r.ok) setToast({ kind: "bad", text: r.error ?? "Something went wrong." });
      else {
        setToast({ kind: "ok", text: okText });
        after?.();
      }
      router.refresh();
    });
  }

  function share() {
    setInvite(null);
    if (picked) {
      run(() => shareSetMember(boardId, picked.id, role), `${picked.name || picked.email} added to the board.`, () => { setPicked(null); setQuery(""); });
      return;
    }
    const q = query.trim();
    if (EMAIL_RE.test(q) && isAdmin) {
      start(async () => {
        const r = await shareInviteEmail(boardId, q, "", role);
        if (r.ok) {
          setInvite({ email: r.email, code: r.code });
          setQuery("");
        } else setToast({ kind: "bad", text: r.error });
        router.refresh();
      });
      return;
    }
    setToast({ kind: "bad", text: isAdmin ? "Pick a person from the list, or type a full email address." : "Pick a person from the list. Only admins can invite new emails." });
  }

  async function copy(text: string, msg: string) {
    try {
      await navigator.clipboard.writeText(text);
      setToast({ kind: "ok", text: msg });
    } catch {
      setToast({ kind: "bad", text: "Could not copy. Select the text and copy it by hand." });
    }
  }

  const linkUrl = link && typeof window !== "undefined" ? `${window.location.origin}/invite/b/${link.token}/${slug(boardName)}` : "";

  return (
    <>
      <Button size="md" className="bd-share" icon={<IconPeople size={16} />} aria-label="Share" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>Share</Button>
      {open && createPortal(
        <div className="share-wrap">
          <button type="button" className="share-scrim" aria-label="Close" onClick={() => setOpen(false)} />
          <section className="share" role="dialog" aria-modal="true" aria-labelledby="share-title">
            <header className="share-head">
              <span className="share-head-icon" aria-hidden="true"><IconPeople size={16} /></span>
              <h2 id="share-title">Share board</h2>
              {toast && (
                <span className={`share-toast ${toast.kind === "ok" ? "is-ok" : "is-bad"}`} role="status">
                  {toast.kind === "ok" && <IconCheck size={14} />} {toast.text}
                </span>
              )}
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setOpen(false)}><IconClose size={18} /></button>
            </header>

            {canManage && (
              <div className="share-add">
                <div className="share-input">
                  <input
                    ref={input}
                    value={picked ? picked.name || picked.email : query}
                    onChange={(e) => { setPicked(null); setQuery(e.target.value); setSuggest(true); }}
                    onFocus={() => setSuggest(true)}
                    onBlur={() => setTimeout(() => setSuggest(false), 120)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); share(); } }}
                    placeholder={isAdmin ? "Email address or name" : "Name of someone in the team"}
                    aria-label="Email address or name"
                  />
                  {suggest && !picked && (matches.length > 0 || (isAdmin && EMAIL_RE.test(query.trim()))) && (
                    <ul className="share-suggest" role="listbox">
                      {matches.map((p) => (
                        <li key={p.id} role="option" aria-selected={false}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => { setPicked(p); setSuggest(false); }}>
                          <Avatar name={p.name || p.email} size={28} />
                          <span><b>{p.name || p.email}</b><small>{p.email}{p.isAdmin ? " · admin" : ""}</small></span>
                        </li>
                      ))}
                      {isAdmin && EMAIL_RE.test(query.trim()) && !people.some((p) => p.email === query.trim().toLowerCase()) && (
                        <li role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={() => { setSuggest(false); share(); }}>
                          <span className="share-new">+</span>
                          <span><b>Invite {query.trim()}</b><small>New login with a one-time code</small></span>
                        </li>
                      )}
                    </ul>
                  )}
                </div>
                <Select ariaLabel="Role" value={role} onChange={(v) => setRole(v as Role)} options={roleOptions} />
                <button type="button" className="btn btn-primary" disabled={pending || (!picked && !query.trim())} onClick={share}>Share</button>
              </div>
            )}

            {invite && (
              <div className="secret share-secret">
                <p className="secret-title">Invite code for <b>{invite.email}</b></p>
                <code>{invite.code}</code>
                <p className="secret-note">Send it privately. They sign up at /signup with this email and code, and are added to this board straight away. Shown only now.</p>
                <button type="button" className="btn btn-light btn-sm" onClick={() => copy(invite.code, "Code copied")}>Copy code</button>
              </div>
            )}

            {canManage && (
              <div className="share-link">
                <span className="share-link-icon"><IconLink size={18} /></span>
                {link ? (
                  <>
                    <div className="share-link-text">
                      <b>Anyone with a Rohtrello login and the link can join as {link.role === "client" ? "a client" : "an editor"}</b>
                      <span>
                        <button type="button" className="btn-link" onClick={() => copy(linkUrl, "Link copied to clipboard")}>Copy link</button>
                        <button type="button" className="btn-link btn-link-muted" disabled={pending}
                          onClick={() => run(() => deleteBoardLink(boardId), "Link deleted. The old link stops working.")}>Delete link</button>
                      </span>
                    </div>
                    <Select ariaLabel="Change permissions" value={link.role} size="sm" options={linkRoleOptions}
                      onChange={(v) => run(() => setBoardLinkRole(boardId, v as Role), "Link permissions changed.")} />
                  </>
                ) : (
                  <div className="share-link-text">
                    <b>Share this board with a link</b>
                    <span>
                      <button type="button" className="btn-link" disabled={pending}
                        onClick={() => start(async () => {
                          const r = await createBoardLink(boardId, "editor");
                          if (!r.ok) setToast({ kind: "bad", text: r.error });
                          else {
                            await copy(`${window.location.origin}/invite/b/${r.token}/${slug(boardName)}`, "Link created and copied to clipboard");
                          }
                          router.refresh();
                        })}>Create link</button>
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="share-tabs" role="tablist">
              <span className="share-tab is-on" role="tab" aria-selected="true">Board members <em>{members.length}</em></span>
            </div>
            <ul className="share-members">
              {members.length === 0 && <li className="muted-sm">Nobody yet. Admins can open every board even without being added.</li>}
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
                    <Avatar name={m.name || m.email} size={34} />
                    <span className="share-who">
                      <b>{m.name || m.email}{self ? " (you)" : ""}</b>
                      <small>{m.email}</small>
                    </span>
                    {locked ? (
                      <span className={`role-pill role-${m.role}`}>{m.role[0].toUpperCase() + m.role.slice(1)}</span>
                    ) : (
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
        </div>,
        document.body,
      )}
    </>
  );
}
