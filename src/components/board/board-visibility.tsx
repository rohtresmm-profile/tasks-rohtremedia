"use client";

// "Change visibility" like Trello (2026-12-17): who can see this board.
// Used as a button in the board bar (opens a small popup) and inside the
// board menu. Only managers and admins can change it; others just see it.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Popover } from "@/components/ui/popover";
import { IconCheck, IconLock, IconPeople } from "@/components/icons";
import { setBoardVisibility, type Visibility } from "@/app/(app)/b/visibility-actions";

function IconGlobe({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" aria-hidden="true">
      <circle cx="10" cy="10" r="7.25" /><path d="M2.9 10h14.2M10 2.75c2 2.1 2.9 4.5 2.9 7.25S12 15.15 10 17.25C8 15.15 7.1 12.75 7.1 10S8 4.85 10 2.75Z" />
    </svg>
  );
}

export const VIS: { value: Visibility; label: string; text: (ws: string) => string; icon: React.ReactNode }[] = [
  { value: "private", label: "Private", icon: <IconLock size={18} />, text: () => "Board members and Rohtrello admins can see and edit this board." },
  { value: "workspace", label: "Workspace", icon: <IconPeople size={18} />, text: (ws) => `Everyone in the ${ws} workspace can see and edit this board.` },
  { value: "public", label: "Public", icon: <IconGlobe size={18} />, text: () => "Anyone signed in to Rohtrello can see this board. Only board members can edit." },
];

export function VisibilityList({ boardId, value, workspace, canManage, onDone }: {
  boardId: string; value: Visibility; workspace: string; canManage: boolean; onDone?: (text: string, ok: boolean) => void;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState<Visibility>(value);
  const [pending, start] = useTransition();
  const pick = (v: Visibility) => {
    if (!canManage || v === current) return;
    const before = current;
    setCurrent(v);
    start(async () => {
      const r = await setBoardVisibility(boardId, v);
      if (!r.ok) { setCurrent(before); onDone?.(r.error, false); return; }
      onDone?.(`Visibility: ${VIS.find((x) => x.value === v)?.label}.`, true);
      router.refresh();
    });
  };
  return (
    <div className="vis-list" role="radiogroup" aria-label="Board visibility">
      {VIS.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={current === o.value} disabled={!canManage || pending}
          className={`vis-item vis-${o.value}${current === o.value ? " is-on" : ""}`} onClick={() => pick(o.value)}>
          <span className="vis-icon">{o.icon}</span>
          <span className="vis-text"><b>{o.label}</b><small>{o.text(workspace)}</small></span>
          {current === o.value && <IconCheck size={16} />}
        </button>
      ))}
      {!canManage && <p className="vis-note">Only the board&apos;s managers and admins can change this.</p>}
    </div>
  );
}

/** The board bar button + popup. */
export function BoardVisibility(p: { boardId: string; value: Visibility; workspace: string; canManage: boolean }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const icon = VIS.find((o) => o.value === p.value)?.icon;
  return (
    <>
      <button type="button" className="bar-btn bar-btn-icon bar-btn-x vis-btn" aria-label={`Change visibility (now ${p.value})`}
        aria-expanded={Boolean(el)} onClick={(e) => setEl(el ? null : e.currentTarget)}>
        {icon}
        <span className="xb" aria-hidden="true">Visibility</span>
      </button>
      {el && (
        <Popover anchor={el} onClose={() => setEl(null)} title="Change visibility" width={340} align="end" className="vis-pop">
          <VisibilityList {...p} onDone={(_, ok) => { if (ok) setEl(null); }} />
        </Popover>
      )}
    </>
  );
}
