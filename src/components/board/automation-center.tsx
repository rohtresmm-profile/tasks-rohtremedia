"use client";

// Board automation: rules like "when a card is added to list Ideas by anyone,
// move the card to the top of list Scripting". Opens from the lightning
// button in the board bar, over the board.
// - Everyone on the board sees the rules; managers and admins create, edit,
//   switch on and off, duplicate and delete them.
// - The database runs the rules (however a card reaches the list), keeps a
//   run count and the last problem, and notifies the rule's maker when a rule
//   cannot run.
import { useEffect, useMemo, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { deleteRule, loadRules, saveRule, setRuleEnabled, type Rule, type RuleInput } from "@/app/(app)/b/automation-actions";
import { loadTargets, type MoveTarget } from "@/app/(app)/b/card-actions";
import { IconAlert, IconBack, IconBolt, IconClose, IconCopy, IconPencil, IconPlus, IconSearch, IconTrash } from "@/components/icons";
import { Select } from "@/components/ui/select";
import { fmtAgo, fmtDateTime } from "@/lib/format";

type ListInfo = { id: string; name: string; kind: string; boardId: string; boardName: string; boardCode: string };
type Draft = RuleInput & { targetBoard: string };

export function AutomationButton(props: { boardId: string; boardName: string; meId: string; canManage: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`bar-btn bar-btn-icon${open ? " is-open" : ""}`} aria-label="Automation" title="Automation" onClick={() => setOpen(true)}>
        <IconBolt size={17} />
      </button>
      {open && createPortal(<AutomationCenter {...props} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function AutomationCenter({ boardId, boardName, meId, canManage, onClose }: {
  boardId: string; boardName: string; meId: string; canManage: boolean; onClose: () => void;
}) {
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [targets, setTargets] = useState<MoveTarget[]>([]);
  const [view, setView] = useState<"rules" | "help">("rules");
  const [editing, setEditing] = useState<{ id?: string; draft: Draft } | null>(null);
  const [query, setQuery] = useState("");
  const [msg, setMsg] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const reload = () => Promise.all([loadRules(boardId), loadTargets()]).then(([r, t]) => { setRules(r); setTargets(t); });
  useEffect(() => { void reload(); }, [boardId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(".rt-options")) return;
      if (editing) setEditing(null); else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing, onClose]);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3200);
    return () => clearTimeout(t);
  }, [msg]);

  const lists = useMemo(() => {
    const m = new Map<string, ListInfo>();
    for (const b of targets) for (const l of b.lists) m.set(l.id, { ...l, boardId: b.id, boardName: b.name, boardCode: b.code });
    return m;
  }, [targets]);
  const here = targets.find((b) => b.id === boardId);

  const blank = (): Draft => {
    const first = here?.lists[0]?.id ?? "";
    const second = here?.lists.find((l) => l.id !== first)?.id ?? "";
    return { triggerKind: "added", triggerList: first, triggerBy: "anyone", actionKind: "move", actionList: second, actionPlace: "top", targetBoard: boardId };
  };
  const fromRule = (r: Rule): Draft => ({ ...r, targetBoard: lists.get(r.actionList)?.boardId ?? boardId });

  const save = (d: Draft, id?: string) => start(async () => {
    const { targetBoard: _t, ...input } = d; // eslint-disable-line @typescript-eslint/no-unused-vars
    const r = await saveRule(boardId, input, id);
    if (!r.ok) { setMsg({ kind: "bad", text: r.error }); return; }
    setMsg({ kind: "ok", text: id ? "Rule saved." : "Rule created. It runs from now on." });
    setEditing(null);
    await reload();
  });

  const toggle = (r: Rule) => {
    setRules((cur) => cur?.map((x) => (x.id === r.id ? { ...x, enabled: !r.enabled } : x)) ?? cur);
    start(async () => {
      const res = await setRuleEnabled(r.id, !r.enabled);
      if (!res.ok) { setMsg({ kind: "bad", text: res.error }); await reload(); }
    });
  };

  const remove = (r: Rule) => start(async () => {
    const res = await deleteRule(r.id);
    setConfirmDel(null);
    if (!res.ok) { setMsg({ kind: "bad", text: res.error }); return; }
    setRules((cur) => cur?.filter((x) => x.id !== r.id) ?? cur);
    setMsg({ kind: "ok", text: "Rule deleted." });
  });

  const byOf = (r: Rule) => (r.triggerBy === "anyone" ? "anyone" : r.createdBy === meId ? "me" : r.createdByName);
  const text = (r: RuleInput, by: string) => sentenceText(r, lists, boardId, by);
  const shown = (rules ?? []).filter((r) => !query.trim() || text(r, byOf(r)).toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="au-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="au" role="dialog" aria-modal="true" aria-label={`Automation for ${boardName}`}>
        <aside className="au-side">
          <p className="au-brand"><span className="au-brand-icon"><IconBolt size={16} /></span> Automation</p>
          <p className="au-side-label">Automations</p>
          <button type="button" className={`au-nav${view === "rules" ? " is-on" : ""}`} onClick={() => { setView("rules"); setEditing(null); }}>
            Rules {rules && rules.length > 0 && <span>{rules.length}</span>}
          </button>
          <p className="au-side-label">More</p>
          <button type="button" className={`au-nav${view === "help" ? " is-on" : ""}`} onClick={() => { setView("help"); setEditing(null); }}>How rules work</button>
          <p className="au-side-note">{canManage ? "Managers and admins can create and change rules." : "Only managers and admins can change rules. You can see them here."}</p>
        </aside>

        <main className="au-main">
          <button type="button" className="icon-btn au-x" aria-label="Close automation" onClick={onClose}><IconClose size={16} /></button>
          {msg && <p className={`au-toast${msg.kind === "bad" ? " is-bad" : ""}`} role={msg.kind === "bad" ? "alert" : "status"}>{msg.text}</p>}

          {view === "help" ? (
            <section className="au-help">
              <h2>How rules work</h2>
              <ol>
                <li><b>When.</b> A rule watches one list on this board. <em>Added to</em> runs when a card is made in that list or moved into it. <em>Moved into</em> runs only for cards moved in from another list.</li>
                <li><b>By whom.</b> <em>Anyone</em> runs it for everybody; <em>me</em> only when the person who made the rule moves the card.</li>
                <li><b>Then.</b> The card is moved, or a copy is made, at the top or bottom of a list on this board or another board you can edit. A card moved to another board gets that board&apos;s next number, and loses labels and members that do not belong there.</li>
                <li><b>Always on.</b> Rules run in the database, so they work however the card got there, even when nobody has the board open.</li>
                <li><b>Safe.</b> If a rule cannot run (the list was archived, its maker lost access, the Ready list refuses an incomplete card), your own move still happens. The rule shows the reason and its maker gets a notification. Rules that lead into each other stop after about three steps.</li>
              </ol>
            </section>
          ) : editing ? (
            <Builder
              draft={editing.draft}
              isNew={!editing.id}
              targets={targets}
              boardId={boardId}
              lists={lists}
              rules={rules ?? []}
              editingId={editing.id}
              busy={pending}
              onCancel={() => setEditing(null)}
              onSave={(d) => save(d, editing.id)}
            />
          ) : (
            <section className="au-rules">
              <header className="au-head">
                <div>
                  <h2>Rules</h2>
                  <p>Move or copy cards on their own when they land in a list.</p>
                </div>
                <label className="au-search"><IconSearch size={15} />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search rules" aria-label="Search rules" />
                </label>
                {canManage && <button type="button" className="btn btn-primary" onClick={() => setEditing({ draft: blank() })}><IconPlus size={16} /> Create rule</button>}
              </header>

              {rules === null ? <p className="au-empty">Loading rules…</p>
                : rules.length === 0 ? (
                  <div className="au-empty">
                    <span className="au-empty-icon" aria-hidden="true"><IconBolt size={24} /></span>
                    <b>No rules on this board yet</b>
                    <p>For example: when a card is added to Thumbnail Requests, move it to the top of To Do on the graphics board.</p>
                    {canManage && <button type="button" className="btn btn-dark btn-sm" onClick={() => setEditing({ draft: blank() })}><IconPlus size={15} /> Create your first rule</button>}
                  </div>
                ) : shown.length === 0 ? <p className="au-empty">No rule matches {`"${query}"`}.</p>
                : (
                  <ul className="au-list">
                    {shown.map((r) => (
                      <li key={r.id} className={`au-rule${r.enabled ? "" : " is-off"}`}>
                        <div className="au-rule-tools">
                          {canManage && <>
                            <button type="button" className="icon-btn" title="Edit" aria-label="Edit rule" onClick={() => setEditing({ id: r.id, draft: fromRule(r) })}><IconPencil size={15} /></button>
                            <button type="button" className="icon-btn" title="Duplicate" aria-label="Duplicate rule" onClick={() => setEditing({ draft: fromRule(r) })}><IconCopy size={15} /></button>
                            {confirmDel === r.id
                              ? <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={() => remove(r)}>Delete rule</button>
                              : <button type="button" className="icon-btn" title="Delete" aria-label="Delete rule" onClick={() => setConfirmDel(r.id)}><IconTrash size={15} /></button>}
                          </>}
                          <span className="au-rule-meta">
                            By {r.createdBy === meId ? "you" : r.createdByName}
                            {r.runCount > 0 && <> · ran {r.runCount} time{r.runCount === 1 ? "" : "s"}</>}
                            {r.lastRunAt && <> · last <time dateTime={r.lastRunAt} title={fmtDateTime(r.lastRunAt)}>{fmtAgo(r.lastRunAt)}</time></>}
                          </span>
                        </div>
                        <Sentence rule={r} lists={lists} boardId={boardId} by={byOf(r)} />
                        {r.lastError && <p className="au-rule-error"><IconAlert size={14} /> Last time it could not run: {r.lastError}</p>}
                        <label className={`au-switch${canManage ? "" : " is-locked"}`}>
                          <input type="checkbox" role="switch" checked={r.enabled} disabled={!canManage || pending} onChange={() => toggle(r)} />
                          <span className="au-switch-track" aria-hidden="true"><i /></span>
                          <span>{r.enabled ? "On for this board" : "Off"}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the rule as a sentence
function sentenceText(r: RuleInput, lists: Map<string, ListInfo>, boardId: string, by: string) {
  const t = lists.get(r.triggerList)?.name ?? "a list";
  const a = lists.get(r.actionList);
  return `when a card is ${r.triggerKind === "added" ? "added to" : "moved into"} list ${t} by ${by === "anyone" ? "anyone" : by}, `
    + `${r.actionKind} the card to the ${r.actionPlace} of list ${a?.name ?? "a list"}${a && a.boardId !== boardId ? ` on board ${a.boardName}` : ""}`;
}

function Sentence({ rule: r, lists, boardId, by }: { rule: RuleInput; lists: Map<string, ListInfo>; boardId: string; by: string }) {
  const t = lists.get(r.triggerList);
  const a = lists.get(r.actionList);
  return (
    <p className="au-sentence">
      When a card is <b>{r.triggerKind === "added" ? "added to" : "moved into"}</b> list <span className="au-chip">{t?.name ?? "a deleted list"}</span>{" "}
      by <b>{by === "anyone" ? "anyone" : by}</b>,{" "}
      <b>{r.actionKind === "move" ? "move" : "copy"}</b> the card to the <b>{r.actionPlace}</b> of list <span className="au-chip">{a?.name ?? "a deleted list"}</span>
      {a && a.boardId !== boardId && <> on board <span className="au-chip au-chip-board">{a.boardName}</span></>}
    </p>
  );
}

// ---------------------------------------------------------------- create / edit
function Builder({ draft: start, isNew, targets, boardId, lists, rules, editingId, busy, onCancel, onSave }: {
  draft: Draft; isNew: boolean; targets: MoveTarget[]; boardId: string; lists: Map<string, ListInfo>; rules: Rule[]; editingId?: string;
  busy: boolean; onCancel: () => void; onSave: (d: Draft) => void;
}) {
  const [d, setD] = useState<Draft>(start);
  const set = (p: Partial<Draft>) => setD((cur) => ({ ...cur, ...p }));
  const here = targets.find((b) => b.id === boardId);
  const target = targets.find((b) => b.id === d.targetBoard) ?? here;
  const targetLists = (target?.lists ?? []).filter((l) => l.id !== d.triggerList);
  const actionOk = targetLists.some((l) => l.id === d.actionList);
  const ok = Boolean(d.triggerList) && actionOk;
  const to = lists.get(d.actionList);
  const loop = rules.find((r) => r.id !== editingId && r.enabled && r.actionKind === "move" && r.triggerList === d.actionList && r.actionList === d.triggerList);

  return (
    <section className="au-build">
      <header className="au-head">
        <button type="button" className="icon-btn" aria-label="Back to rules" onClick={onCancel}><IconBack size={16} /></button>
        <div>
          <h2>{isNew ? "Create a rule" : "Edit rule"}</h2>
          <p>Pick when it runs and what it does. The sentence at the bottom shows the rule as it will be saved.</p>
        </div>
      </header>

      <div className="au-step">
        <span className="au-step-n">1</span>
        <div className="au-step-body">
          <p className="au-step-title">When</p>
          <div className="au-line">
            <span>a card is</span>
            <Select ariaLabel="Trigger" size="sm" value={d.triggerKind} onChange={(v) => set({ triggerKind: v as Draft["triggerKind"] })}
              options={[{ value: "added", label: "added to", hint: "Made in the list or moved into it" }, { value: "moved_into", label: "moved into", hint: "Only cards moved in from another list" }]} />
            <span>list</span>
            <Select ariaLabel="List to watch" size="sm" value={d.triggerList} onChange={(v) => set({ triggerList: v, actionList: v === d.actionList ? "" : d.actionList })}
              options={(here?.lists ?? []).map((l) => ({ value: l.id, label: l.name }))} />
            <span>by</span>
            <Select ariaLabel="By whom" size="sm" value={d.triggerBy} onChange={(v) => set({ triggerBy: v as Draft["triggerBy"] })}
              options={[{ value: "anyone", label: "anyone" }, { value: "me", label: "me", hint: "Only when I move the card" }]} />
          </div>
        </div>
      </div>

      <div className="au-step">
        <span className="au-step-n">2</span>
        <div className="au-step-body">
          <p className="au-step-title">Then</p>
          <div className="au-line">
            <Select ariaLabel="Action" size="sm" value={d.actionKind} onChange={(v) => set({ actionKind: v as Draft["actionKind"] })}
              options={[{ value: "move", label: "move" }, { value: "copy", label: "copy", hint: "Makes a new card, the original stays" }]} />
            <span>the card to the</span>
            <Select ariaLabel="Top or bottom" size="sm" value={d.actionPlace} onChange={(v) => set({ actionPlace: v as Draft["actionPlace"] })}
              options={[{ value: "top", label: "top" }, { value: "bottom", label: "bottom" }]} />
            <span>of list</span>
            <Select ariaLabel="Target list" size="sm" value={actionOk ? d.actionList : ""} placeholder="Pick a list" onChange={(v) => set({ actionList: v })}
              options={targetLists.map((l) => ({ value: l.id, label: l.name, hint: l.kind === "done" ? "Done list" : l.kind === "ready" ? "Ready list" : undefined }))} />
            <span>on board</span>
            <Select ariaLabel="Target board" size="sm" value={d.targetBoard} onChange={(v) => set({ targetBoard: v, actionList: "" })}
              options={targets.map((b) => ({ value: b.id, label: b.id === boardId ? `${b.name} (this board)` : b.name }))} />
          </div>
        </div>
      </div>

      <div className="au-step">
        <span className="au-step-n">3</span>
        <div className="au-step-body">
          <p className="au-step-title">Check and save</p>
          {ok ? <Sentence rule={d} lists={lists} boardId={boardId} by={d.triggerBy === "me" ? "me" : "anyone"} />
            : <p className="au-sentence is-empty">Pick a list to move or copy to.</p>}
          {to?.kind === "done" && <p className="au-note">Cards that reach a Done list start the 15-day delete clock.</p>}
          {to?.kind === "ready" && <p className="au-note">The Ready list only takes complete cards; incomplete cards stay where they are and the rule reports why.</p>}
          {loop && <p className="au-note">Another rule moves cards from {lists.get(loop.triggerList)?.name} back to {lists.get(loop.actionList)?.name}. Rules stop after about three steps, but this pair will bounce cards.</p>}
          <div className="au-actions">
            <button type="button" className="btn btn-primary" disabled={!ok || busy} onClick={() => onSave(d)}>{busy ? "Saving…" : isNew ? "Save rule" : "Save changes"}</button>
            <button type="button" className="btn btn-light" onClick={onCancel}>Cancel</button>
          </div>
        </div>
      </div>
    </section>
  );
}
