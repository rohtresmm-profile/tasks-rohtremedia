"use client";

// Workspace settings: rename (owners of a company or team workspace) and
// delete (owners of a team workspace with no boards left). The database
// functions check who may do it; this only shows the controls.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteWorkspace, renameWorkspace } from "@/app/(app)/workspace-actions";

export function WorkspaceForm({ id, name, canRename, canDelete }: { id: string; name: string; canRename: boolean; canDelete: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(name);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, start] = useTransition();
  const clean = v.replace(/\s+/g, " ").trim();

  return (
    <>
      {canRename && (
        <form className="form" onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await renameWorkspace(id, clean);
            setMsg(r.ok ? { ok: true, text: "Workspace renamed." } : { ok: false, text: r.error });
            if (r.ok) router.refresh();
          });
        }}>
          <label className="field"><span>Workspace name</span>
            <input value={v} onChange={(e) => { setV(e.target.value); setMsg(null); }} maxLength={60} required />
          </label>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={pending || !clean || clean === name}>Save name</button>
          </div>
        </form>
      )}
      {msg && <p className={msg.ok ? "st-ok" : "st-err"} role="status">{msg.text}</p>}
      {canDelete && (
        <div className="st-danger">
          <div className="st-row-text">
            <b>Delete this workspace</b>
            <span>Deletes the workspace and every board in it, with their lists, cards, comments and files, for everyone. It cannot be undone.</span>
          </div>
          {asking ? (
            <div className="st-actions st-confirm">
              <input className="pk-search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={`Type ${name} to confirm`}
                aria-label="Workspace name to confirm" autoComplete="off" spellCheck={false} autoFocus />
              <button type="button" className="btn btn-danger btn-sm" disabled={pending || typed.trim().toLowerCase() !== name.trim().toLowerCase()} onClick={() => start(async () => {
                const r = await deleteWorkspace(id, typed);
                if (!r.ok) { setMsg({ ok: false, text: r.error }); setAsking(false); return; }
                router.push("/boards");
                router.refresh();
              })}>{pending ? "Deleting…" : "Yes, delete it"}</button>
              <button type="button" className="btn btn-light btn-sm" onClick={() => { setAsking(false); setTyped(""); }}>Cancel</button>
            </div>
          ) : (
            <button type="button" className="btn btn-light btn-sm st-del" onClick={() => setAsking(true)}>Delete workspace</button>
          )}
        </div>
      )}
    </>
  );
}
