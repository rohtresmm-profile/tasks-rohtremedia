"use client";

// Workspace switcher at the top of the sidebar (2026-12-17): shows the
// workspace you are in; click to switch, create a new one, or rename /
// delete one you own. Personal is everyone's own; RohTre Media is the company.
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LogoMark } from "@/components/brand";
import { IconCheck, IconPencil, IconPlus, IconTrash } from "@/components/icons";
import { createWorkspace, deleteWorkspace, renameWorkspace, switchWorkspace } from "@/app/(app)/workspace-actions";

export type WsItem = { id: string; name: string; kind: "company" | "team" | "personal"; role: "owner" | "member" | null };

const KIND_LABEL = { company: "Company", personal: "Only you", team: "Workspace" } as const;

function WsMark({ ws, size = 34 }: { ws: WsItem; size?: number }) {
  if (ws.kind === "company") return <LogoMark size={size} />;
  return (
    <span className={`ws-mark ws-mark-${ws.kind}`} style={{ width: size, height: size }} aria-hidden="true">
      {ws.kind === "personal" ? (
        <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
          <circle cx="10" cy="7" r="3.2" /><path d="M3.8 17c.8-3.2 3.2-5 6.2-5s5.4 1.8 6.2 5" />
        </svg>
      ) : ws.name.trim().slice(0, 1).toUpperCase()}
    </span>
  );
}

export function WorkspaceSwitcher({ current, all, isAdmin }: { current: WsItem | null; all: WsItem[]; isAdmin: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"list" | "new" | "edit" | "delete">("list");
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]);

  function close() { setOpen(false); setMode("list"); setErr(""); }
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => start(async () => {
    setErr("");
    const r = await fn();
    if (!r.ok) { setErr(r.error ?? "Something went wrong."); return; }
    after?.();
    close();
    router.push("/boards");
    router.refresh();
  });

  // someone in no workspace yet sees "Create a workspace" here (2026-12-19:
  // there are no built-in workspaces any more)
  const none = !current;
  const cur: WsItem = current ?? { id: "", name: "No workspace yet", kind: "team", role: null };
  const canEdit = !none && cur.kind === "team" && (cur.role === "owner" || isAdmin);

  return (
    <div className="ws-switch" ref={box}>
      <button type="button" className={`workspace ws-btn${open ? " is-open" : ""}`} aria-haspopup="menu" aria-expanded={open} onClick={() => (open ? close() : (setOpen(true), none && (setName(""), setMode("new"))))}>
        {none ? <span className="ws-mark ws-mark-team" style={{ width: 34, height: 34 }} aria-hidden="true">+</span> : <WsMark ws={cur} />}
        <span className="ws-btn-text">
          <strong>{cur.name}</strong>
          <span>{none ? "Create one to start" : cur.kind === "company" ? (isAdmin ? "Admin" : "Workspace") : KIND_LABEL[cur.kind]}</span>
        </span>
        <svg className="ws-caret" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 8 4-4 4 4M6 12l4 4 4-4" /></svg>
      </button>

      {open && (
        <div className="ws-pop" role="menu">
          {mode === "list" && (
            <>
              <p className="ws-pop-label">Workspaces</p>
              <ul className="ws-list">
                {all.map((w) => (
                  <li key={w.id}>
                    <button type="button" role="menuitemradio" aria-checked={w.id === cur.id} className={`ws-item${w.id === cur.id ? " is-on" : ""}`}
                      disabled={pending} onClick={() => (w.id === cur.id ? close() : run(() => switchWorkspace(w.id)))}>
                      <WsMark ws={w} size={28} />
                      <span className="ws-item-text"><b>{w.name}</b><small>{KIND_LABEL[w.kind]}{w.kind === "team" && w.role === "owner" ? " · owner" : ""}</small></span>
                      {w.id === cur.id && <IconCheck size={15} />}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="ws-pop-foot">
                <button type="button" className="ws-action" onClick={() => { setName(""); setMode("new"); }}><IconPlus size={15} /> Create workspace</button>
                {canEdit && <button type="button" className="ws-action" onClick={() => { setName(cur.name); setMode("edit"); }}><IconPencil size={15} /> Rename workspace</button>}
                {canEdit && <button type="button" className="ws-action is-danger" onClick={() => { setName(""); setErr(""); setMode("delete"); }}><IconTrash size={15} /> Delete workspace</button>}
              </div>
            </>
          )}

          {mode === "delete" && (
            <form className="ws-form" onSubmit={(e) => { e.preventDefault(); run(() => deleteWorkspace(cur.id, name)); }}>
              <p className="ws-pop-label">Delete workspace</p>
              <p className="ws-note ws-warn">This deletes <b>{cur.name}</b> and every board in it, with their lists, cards, comments and files, for everyone. It cannot be undone.</p>
              <label className="ws-confirm"><span>Type <b>{cur.name}</b> to confirm</span>
                <input className="pk-search" value={name} maxLength={60} autoFocus autoComplete="off" spellCheck={false}
                  aria-label="Workspace name to confirm" onChange={(e) => setName(e.target.value)} />
              </label>
              {err && <p className="field-msg">{err}</p>}
              <div className="ws-form-actions">
                <button type="button" className="btn btn-light btn-sm" onClick={() => { setMode("list"); setErr(""); }}>Back</button>
                <button type="submit" className="btn btn-danger btn-sm"
                  disabled={pending || name.trim().toLowerCase() !== cur.name.trim().toLowerCase()}>{pending ? "Deleting…" : "Delete for good"}</button>
              </div>
            </form>
          )}

          {(mode === "new" || mode === "edit") && (
            <form className="ws-form" onSubmit={(e) => {
              e.preventDefault();
              if (mode === "new") run(() => createWorkspace(name));
              else run(() => renameWorkspace(cur.id, name));
            }}>
              <p className="ws-pop-label">{mode === "new" ? "Create a workspace" : "Rename workspace"}</p>
              <input className="pk-search" value={name} maxLength={60} autoFocus placeholder="Workspace name, like “Side projects”"
                aria-label="Workspace name" onChange={(e) => setName(e.target.value)} />
              {mode === "new" && <p className="ws-note">Only you are in it at first. Share its boards with people like any other board.</p>}
              {err && <p className="field-msg">{err}</p>}
              <div className="ws-form-actions">
                <button type="button" className="btn btn-light btn-sm" onClick={() => { setMode("list"); setErr(""); }}>Back</button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={pending || !name.trim()}>{mode === "new" ? "Create" : "Save"}</button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
