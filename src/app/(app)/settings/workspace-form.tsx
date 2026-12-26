"use client";

// Workspace settings: rename (owners of a company or team workspace) and
// delete (owners of a team workspace with no boards left). The database
// functions check who may do it; this only shows the controls.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useMessage } from "@/components/board/use-message";
import { Button } from "@/components/ui/core/button";
import { Setting } from "@/components/ui/core/setting";
import { deleteWorkspace, renameWorkspace } from "@/app/(app)/workspace-actions";

export function WorkspaceForm({ id, name, canRename, canDelete }: { id: string; name: string; canRename: boolean; canDelete: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(name);
  const [say, message] = useMessage();
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, start] = useTransition();
  const clean = v.replace(/\s+/g, " ").trim();

  return (
    <>
      <div className="ad-box">
        {canRename && (
          <form onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await renameWorkspace(id, clean);
              say(r.ok, r.ok ? "Workspace renamed." : r.error);
              if (r.ok) router.refresh();
            });
          }}>
            <Setting title="Workspace name" text="Shown in the sidebar and on everyone's home page.">
              <span className="ad-ctl">
                <input className="ui-input ad-input" value={v} onChange={(e) => setV(e.target.value)} maxLength={60} required aria-label="Workspace name" />
                <Button kind="primary" size="md" type="submit" loading={pending && !asking} disabled={!clean || clean === name}>Save name</Button>
              </span>
            </Setting>
          </form>
        )}
        {canDelete && (
          <Setting title="Delete this workspace" text="Deletes the workspace and every board in it, with their lists, cards, comments and files, for everyone. It cannot be undone.">
            {!asking && <Button size="md" risky onClick={() => setAsking(true)}>Delete workspace</Button>}
          </Setting>
        )}
        {canDelete && asking && (
          <Setting title={<>Type {name} to confirm</>}>
            <span className="ad-ctl">
              <input className="ui-input ad-input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={name}
                aria-label="Workspace name to confirm" autoComplete="off" spellCheck={false} autoFocus />
              <Button size="md" onClick={() => { setAsking(false); setTyped(""); }}>Cancel</Button>
              <Button kind="danger" size="md" loading={pending} disabled={typed.trim().toLowerCase() !== name.trim().toLowerCase()} onClick={() => start(async () => {
                const r = await deleteWorkspace(id, typed);
                if (!r.ok) { say(false, r.error); setAsking(false); return; }
                router.push("/boards");
                router.refresh();
              })}>Yes, delete it</Button>
            </span>
          </Setting>
        )}
      </div>
      {message}
    </>
  );
}
