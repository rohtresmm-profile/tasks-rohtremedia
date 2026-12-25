"use client";

// Workspace switcher at the top of the sidebar (2026-12-17): shows the
// workspace you are in; click to switch, create a new one, or rename /
// delete one you own. Personal is everyone's own; RohTre Media is the company.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LogoMark } from "@/components/brand";
import { IconPencil, IconPlus, IconTrash } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { Menu, MenuItem, MenuLabel, MenuLine } from "@/components/ui/core/menu";
import { Popover } from "@/components/ui/core/popover";
import { usePopup } from "@/components/ui/core/steps";
import { createWorkspace, deleteWorkspace, renameWorkspace, switchWorkspace } from "@/app/(app)/workspace-actions";

export type WsItem = { id: string; name: string; kind: "company" | "team" | "personal"; role: "owner" | "member" | null };
type Result = { ok: boolean; error?: string };

const KIND_LABEL = { company: "Company", personal: "Only you", team: "Workspace" } as const;

function WsMark({ ws, size = 32 }: { ws: WsItem; size?: number }) {
  if (ws.kind === "company") return <LogoMark size={size} />;
  return (
    <span className="sh-ws-mark" data-kind={ws.kind} style={{ width: size, height: size }} aria-hidden="true">
      {ws.kind === "personal" ? (
        <svg width={16} height={16} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
          <circle cx="10" cy="7" r="3.2" /><path d="M3.8 17c.8-3.2 3.2-5 6.2-5s5.4 1.8 6.2 5" />
        </svg>
      ) : ws.name.trim().slice(0, 1).toUpperCase()}
    </span>
  );
}

export function WorkspaceSwitcher({ current, all, isAdmin }: { current: WsItem | null; all: WsItem[]; isAdmin: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  /** Runs a change, then closes and shows that workspace's boards. */
  const run = (fn: () => Promise<Result>, fail: (text: string) => void) => start(async () => {
    fail("");
    const r = await fn();
    if (!r.ok) { fail(r.error ?? "Something went wrong."); return; }
    setOpen(false);
    router.push("/boards");
    router.refresh();
  });

  // someone in no workspace yet sees "Create a workspace" here (2026-12-19:
  // there are no built-in workspaces any more)
  const none = !current;
  const cur: WsItem = current ?? { id: "", name: "No workspace yet", kind: "team", role: null };
  const canEdit = !none && cur.kind === "team" && (cur.role === "owner" || isAdmin);

  const trigger = (
    <button type="button" className="sh-ws">
      {none ? <span className="sh-ws-mark" data-kind="team" style={{ width: 32, height: 32 }} aria-hidden="true">+</span> : <WsMark ws={cur} />}
      <span className="sh-ws-text">
        <strong>{cur.name}</strong>
        <span>{none ? "Create one to start" : cur.kind === "company" ? (isAdmin ? "Admin" : "Workspace") : KIND_LABEL[cur.kind]}</span>
      </span>
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 8 4-4 4 4M6 12l4 4 4-4" /></svg>
    </button>
  );
  const change = (next: boolean) => { setOpen(next); setErr(""); };

  if (none) {
    return (
      <Popover title="Create a workspace" size="sm" open={open} onOpenChange={change} trigger={trigger}>
        <NameForm isNew pending={pending} onSave={(name, fail) => run(() => createWorkspace(name), fail)} />
      </Popover>
    );
  }
  return (
    <Menu label="Workspaces" open={open} onOpenChange={change} trigger={trigger} steps={{
      new: { title: "Create a workspace", content: <NameForm isNew pending={pending} onSave={(name, fail) => run(() => createWorkspace(name), fail)} /> },
      edit: { title: "Rename workspace", content: <NameForm start={cur.name} pending={pending} onSave={(name, fail) => run(() => renameWorkspace(cur.id, name), fail)} /> },
      delete: { title: "Delete workspace", content: <DeleteForm name={cur.name} pending={pending} onDelete={(typed, fail) => run(() => deleteWorkspace(cur.id, typed), fail)} /> },
    }}>
      <MenuLabel>Workspaces</MenuLabel>
      {all.map((w) => (
        <MenuItem key={w.id} checked={w.id === cur.id} radio media={<WsMark ws={w} size={28} />} text={w.name} disabled={pending} keepOpen={w.id !== cur.id}
          note={`${KIND_LABEL[w.kind]}${w.kind === "team" && w.role === "owner" ? " · owner" : ""}`}
          onSelect={() => { if (w.id !== cur.id) run(() => switchWorkspace(w.id), setErr); }}>
          {w.name}
        </MenuItem>
      ))}
      {err && <p className="ui-error sh-none" role="alert">{err}</p>}
      <MenuLine />
      <MenuItem icon={<IconPlus size={18} />} step="new">Create workspace</MenuItem>
      {canEdit && <MenuItem icon={<IconPencil size={18} />} step="edit">Rename workspace</MenuItem>}
      {canEdit && <MenuItem icon={<IconTrash size={18} />} danger step="delete">Delete workspace</MenuItem>}
    </Menu>
  );
}

function NameForm({ start = "", isNew = false, pending, onSave }: {
  start?: string;
  isNew?: boolean;
  pending: boolean;
  onSave: (name: string, fail: (text: string) => void) => void;
}) {
  const popup = usePopup();
  const [name, setName] = useState(start);
  const [err, setErr] = useState("");
  return (
    <form className="sh-form" onSubmit={(e) => { e.preventDefault(); onSave(name, setErr); }}>
      <input className="ui-input" value={name} maxLength={60} placeholder="Workspace name, like “Side projects”" aria-label="Workspace name" onChange={(e) => setName(e.target.value)} />
      {isNew && <p className="ui-help">Only you are in it at first. Share its boards with people like any other board.</p>}
      {err && <p className="ui-error" role="alert">{err}</p>}
      <div className="sh-form-end">
        <Button size="sm" onClick={popup.step ? popup.back : popup.close}>{popup.step ? "Back" : "Cancel"}</Button>
        <Button size="sm" kind="primary" type="submit" loading={pending} disabled={!name.trim()}>{isNew ? "Create" : "Save"}</Button>
      </div>
    </form>
  );
}

function DeleteForm({ name, pending, onDelete }: { name: string; pending: boolean; onDelete: (typed: string, fail: (text: string) => void) => void }) {
  const popup = usePopup();
  const [typed, setTyped] = useState("");
  const [err, setErr] = useState("");
  return (
    <form className="sh-form" onSubmit={(e) => { e.preventDefault(); onDelete(typed, setErr); }}>
      <p className="sh-warn">This deletes <b>{name}</b> and every board in it, with their lists, cards, comments and files, for everyone. It cannot be undone.</p>
      <label className="ui-field"><span>Type <b>{name}</b> to confirm</span>
        <input className="ui-input" value={typed} maxLength={60} autoComplete="off" spellCheck={false} aria-label="Workspace name to confirm" onChange={(e) => setTyped(e.target.value)} />
      </label>
      {err && <p className="ui-error" role="alert">{err}</p>}
      <div className="sh-form-end">
        <Button size="sm" onClick={popup.back}>Back</Button>
        <Button size="sm" kind="danger" type="submit" loading={pending} disabled={typed.trim().toLowerCase() !== name.trim().toLowerCase()}>Delete for good</Button>
      </div>
    </form>
  );
}
