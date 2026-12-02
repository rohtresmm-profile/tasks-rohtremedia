"use client";

// Board automation, like Trello's rule builder, in Rohtrello's look.
// - Lightning button in the board bar opens the Automation centre over the board.
// - Rules: one trigger (Card move, Card changes, Dates, Checklists, Card
//   content, Fields; by anyone or only by the rule's maker) and up to six
//   actions run in order (move, copy, status, labels, members, dates, comment).
// - Three steps: Select trigger > Select actions > Review and save.
// - Everyone on the board sees the rules; managers and admins change them.
//   The database runs them, counts runs, keeps the last problem and tells
//   the maker when a rule could not run.
import { useEffect, useMemo, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { deleteRule, loadRules, saveRule, setRuleEnabled, type Rule } from "@/app/(app)/b/automation-actions";
import { loadTargets, type MoveTarget } from "@/app/(app)/b/card-actions";
import {
  IconAlert, IconArrowRight, IconBack, IconBolt, IconCalendar, IconCheck, IconCheckBox, IconChevron, IconClock, IconClose, IconComment, IconCopy,
  IconFields, IconMove, IconPencil, IconPeople, IconPlus, IconSearch, IconTag, IconTrash,
} from "@/components/icons";
import { Select, type Option } from "@/components/ui/select";
import {
  ACTION_GROUPS, actionPieces, MAX_ACTIONS, piecesText, ruleProblem, TRIGGER_GROUPS, TRIGGERS, triggerPieces,
  type Action, type ActionType, type Names, type Piece, type Trigger, type TriggerType,
} from "@/lib/automation";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { hueOf, type BoardLabel } from "@/lib/labels";

type Person = { id: string; name: string };
type Field = { id: string; name: string };
type Ctx = { boardId: string; meId: string; canManage: boolean; labels: BoardLabel[]; people: Person[]; fields: Field[] };

export function AutomationButton(props: { boardId: string; boardName: string; meId: string; canManage: boolean; labels: BoardLabel[]; people: Person[]; fields: Field[] }) {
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

const TRIGGER_TAB_ICON: Record<string, React.ReactNode> = {
  move: <IconArrowRight size={18} />, changes: <IconPencil size={18} />, dates: <IconClock size={18} />,
  checklists: <IconCheckBox size={18} />, content: <IconComment size={18} />, fields: <IconFields size={18} />,
};
const ACTION_TAB_ICON: Record<string, React.ReactNode> = {
  move: <IconMove size={18} />, status: <IconCheck size={18} />, labels: <IconTag size={18} />,
  members: <IconPeople size={18} />, dates: <IconCalendar size={18} />, comment: <IconComment size={18} />,
};

function AutomationCenter({ boardId, boardName, meId, canManage, labels, people, fields, onClose }: Ctx & { boardName: string; onClose: () => void }) {
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [targets, setTargets] = useState<MoveTarget[]>([]);
  const [view, setView] = useState<"rules" | "help">("rules");
  const [editing, setEditing] = useState<{ id?: string; trigger: Trigger | null; actions: Action[] } | null>(null);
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

  const names = useNames(targets, labels, people, fields, boardId);
  const namesFor = (r: Rule): Names => ({ ...names, makerName: r.createdBy === meId ? "you" : r.createdByName });

  const save = (trigger: Trigger, actions: Action[], id?: string) => start(async () => {
    const r = await saveRule(boardId, trigger, actions, id);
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

  const text = (r: Rule) => [piecesText(triggerPieces(r.trigger, namesFor(r))), ...r.actions.map((a) => piecesText(actionPieces(a, namesFor(r))))].join(" ");
  const shown = (rules ?? []).filter((r) => !query.trim() || text(r).toLowerCase().includes(query.trim().toLowerCase()));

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
                <li><b>Trigger.</b> Something that happens on this board: a card added, moved, archived, completed; a label or member added or removed; a due date set; a checklist finished; a comment or link added; a custom field set. Pick <em>by anyone</em>, or <em>by me</em> to run it only when the rule&apos;s maker does it.</li>
                <li><b>Actions.</b> Up to six, run in order on that card: move or copy it (this or another board you can edit), mark it complete or not, archive it, add or remove a label or a person, set or remove the due date, or post a comment as the rule&apos;s maker.</li>
                <li><b>Always on.</b> Rules run in the database, so they work however the change was made, even when nobody has the board open. A rule&apos;s actions can trigger other rules, up to a few steps.</li>
                <li><b>Safe.</b> If a rule cannot run (a list was archived, its maker lost access, the Ready list refuses an incomplete card), your own change still happens. The rule shows the reason and its maker gets a notification.</li>
                <li><b>Moving to another board</b> gives the card that board&apos;s next number, and drops labels and members that do not belong there.</li>
              </ol>
            </section>
          ) : editing ? (
            <Builder
              key={editing.id ?? "new"}
              start={editing}
              targets={targets}
              ctx={{ boardId, meId, canManage, labels, people, fields }}
              names={{ ...names, makerName: "you" }}
              busy={pending}
              onCancel={() => setEditing(null)}
              onSave={(t, a) => save(t, a, editing.id)}
            />
          ) : (
            <section className="au-rules">
              <header className="au-head">
                <div>
                  <h2>Rules</h2>
                  <p>When something happens on this board, do something to the card.</p>
                </div>
                <label className="au-search"><IconSearch size={15} />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search rules" aria-label="Search rules" />
                </label>
                {canManage && <button type="button" className="btn btn-primary" onClick={() => setEditing({ trigger: null, actions: [] })}><IconPlus size={16} /> Create rule</button>}
              </header>

              {rules === null ? <p className="au-empty">Loading rules…</p>
                : rules.length === 0 ? (
                  <div className="au-empty">
                    <span className="au-empty-icon" aria-hidden="true"><IconBolt size={24} /></span>
                    <b>No rules on this board yet</b>
                    <p>For example: when a card is added to Thumbnail Requests, move it to the top of To Do on the graphics board and add the Urgent label.</p>
                    {canManage && <button type="button" className="btn btn-dark btn-sm" onClick={() => setEditing({ trigger: null, actions: [] })}><IconPlus size={15} /> Create your first rule</button>}
                  </div>
                ) : shown.length === 0 ? <p className="au-empty">No rule matches {`"${query}"`}.</p>
                : (
                  <ul className="au-list">
                    {shown.map((r) => (
                      <li key={r.id} className={`au-rule${r.enabled ? "" : " is-off"}`}>
                        <div className="au-rule-tools">
                          {canManage && <>
                            <button type="button" className="icon-btn" title="Edit" aria-label="Edit rule" onClick={() => setEditing({ id: r.id, trigger: r.trigger, actions: r.actions })}><IconPencil size={15} /></button>
                            <button type="button" className="icon-btn" title="Duplicate" aria-label="Duplicate rule" onClick={() => setEditing({ trigger: r.trigger, actions: r.actions })}><IconCopy size={15} /></button>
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
                        <RuleSentence trigger={r.trigger} actions={r.actions} names={namesFor(r)} />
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

// ---------------------------------------------------------------- names for sentences
function useNames(targets: MoveTarget[], labels: BoardLabel[], people: Person[], fields: Field[], boardId: string): Names {
  return useMemo(() => {
    const lists = new Map<string, { name: string; boardId: string; boardName: string }>();
    for (const b of targets) for (const l of b.lists) lists.set(l.id, { name: l.name, boardId: b.id, boardName: b.name });
    return {
      list: (id) => (id ? lists.get(id) ?? null : null),
      label: (id) => { const l = labels.find((x) => x.id === id); return l ? { name: l.name, color: l.color } : null; },
      person: (id) => people.find((p) => p.id === id)?.name ?? null,
      field: (id) => fields.find((f) => f.id === id)?.name ?? null,
      boardId,
      makerName: "you",
    };
  }, [targets, labels, people, fields, boardId]);
}

function Pieces({ pieces }: { pieces: Piece[] }) {
  return (
    <>
      {pieces.map((p, i) => typeof p === "string" ? <span key={i}>{p}</span>
        : "b" in p ? <b key={i}>{p.b}</b>
        : <span key={i} className={`au-chip${p.tone === "board" ? " au-chip-board" : ""}${p.tone === "label" ? ` au-chip-label lbl lc-${p.color ?? "none"} lh-${hueOf((p.color ?? "none") as BoardLabel["color"])}` : ""}`}>{p.chip}</span>)}
    </>
  );
}

function RuleSentence({ trigger, actions, names }: { trigger: Trigger; actions: Action[]; names: Names }) {
  return (
    <div className="au-sentence">
      <p className="au-when"><Pieces pieces={triggerPieces(trigger, names)} /></p>
      <ol className="au-then">
        {actions.map((a, i) => <li key={i}><Pieces pieces={actionPieces(a, names)} /></li>)}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------- builder
function Builder({ start, targets, ctx, names, busy, onCancel, onSave }: {
  start: { id?: string; trigger: Trigger | null; actions: Action[] }; targets: MoveTarget[]; ctx: Ctx; names: Names;
  busy: boolean; onCancel: () => void; onSave: (t: Trigger, a: Action[]) => void;
}) {
  const [trigger, setTrigger] = useState<Trigger | null>(start.trigger);
  const [actions, setActions] = useState<Action[]>(start.actions);
  const [step, setStep] = useState<1 | 2 | 3>(start.trigger ? (start.actions.length ? 3 : 2) : 1);
  const [tTab, setTTab] = useState(TRIGGER_GROUPS.find((g) => start.trigger && g.items.includes(start.trigger.type))?.id ?? "move");
  const [aTab, setATab] = useState("move");
  const problem = ruleProblem(trigger, actions);
  const isNew = !start.id;

  const Step = ({ n, label }: { n: 1 | 2 | 3; label: string }) => {
    const done = (n === 1 && trigger) || (n === 2 && actions.length > 0);
    const reachable = n === 1 || (n === 2 && trigger) || (n === 3 && trigger && actions.length > 0);
    return (
      <button type="button" className={`au-stepper-item${step === n ? " is-on" : ""}${done ? " is-done" : ""}`} disabled={!reachable} onClick={() => setStep(n)}>
        <span className="au-stepper-n">{done && step !== n ? <IconCheck size={13} /> : n}</span>{label}
      </button>
    );
  };

  return (
    <section className="au-build">
      <header className="au-head">
        <button type="button" className="icon-btn" aria-label="Back to rules" onClick={onCancel}><IconBack size={16} /></button>
        <div><h2>{isNew ? "Create a rule" : "Edit rule"}</h2></div>
        <button type="button" className="btn btn-light" onClick={onCancel}>Cancel</button>
        <button type="button" className="btn btn-primary" disabled={Boolean(problem) || busy} onClick={() => trigger && onSave(trigger, actions)}>{busy ? "Saving…" : "Save"}</button>
      </header>

      <nav className="au-stepper" aria-label="Steps">
        <Step n={1} label="Select trigger" /><IconChevron size={14} className="au-stepper-sep" />
        <Step n={2} label="Select actions" /><IconChevron size={14} className="au-stepper-sep" />
        <Step n={3} label="Review and save" />
      </nav>

      {step === 1 && (
        <div className="au-pick">
          <p className="au-pick-title">Select trigger</p>
          <Tabs groups={TRIGGER_GROUPS} icons={TRIGGER_TAB_ICON} value={tTab} onChange={setTTab} />
          <div className="au-rows">
            {TRIGGER_GROUPS.find((g) => g.id === tTab)!.items.map((type) => (
              <TriggerRow key={type} type={type} ctx={ctx} targets={targets} initial={trigger?.type === type ? trigger : undefined}
                onPick={(t) => { setTrigger(t); setStep(2); }} />
            ))}
          </div>
        </div>
      )}

      {step === 2 && trigger && (
        <div className="au-pick">
          <div className="au-picked">
            <span className="au-picked-tag">Trigger</span>
            <p><Pieces pieces={triggerPieces(trigger, names)} /></p>
            <button type="button" className="btn btn-light btn-sm" onClick={() => setStep(1)}>Change</button>
          </div>
          {actions.length > 0 && (
            <div className="au-picked au-picked-list">
              <span className="au-picked-tag">Actions</span>
              <ol>
                {actions.map((a, i) => (
                  <li key={i}>
                    <span className="au-picked-n">{i + 1}</span>
                    <p><Pieces pieces={actionPieces(a, names)} /></p>
                    <button type="button" className="icon-btn" aria-label="Move up" title="Move up" disabled={i === 0}
                      onClick={() => setActions((cur) => { const n = [...cur]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; })}><IconChevron size={14} className="au-up" /></button>
                    <button type="button" className="icon-btn" aria-label="Remove action" title="Remove" onClick={() => setActions((cur) => cur.filter((_, j) => j !== i))}><IconTrash size={14} /></button>
                  </li>
                ))}
              </ol>
              <button type="button" className="btn btn-dark btn-sm au-next" onClick={() => setStep(3)}>Next: review <IconArrowRight size={14} /></button>
            </div>
          )}
          <p className="au-pick-title">{actions.length ? "Add another action" : "Select action"}{actions.length >= MAX_ACTIONS && <small> (up to {MAX_ACTIONS})</small>}</p>
          <Tabs groups={ACTION_GROUPS} icons={ACTION_TAB_ICON} value={aTab} onChange={setATab} />
          <div className="au-rows">
            {ACTION_GROUPS.find((g) => g.id === aTab)!.items.map((type) => (
              <ActionRow key={type} type={type} ctx={ctx} targets={targets} trigger={trigger} disabled={actions.length >= MAX_ACTIONS}
                onPick={(a) => setActions((cur) => [...cur, a])} />
            ))}
          </div>
        </div>
      )}

      {step === 3 && trigger && (
        <div className="au-pick">
          <p className="au-pick-title">Review and save</p>
          <RuleSentence trigger={trigger} actions={actions} names={names} />
          {problem && <p className="au-note">{problem}</p>}
          <Warnings actions={actions} targets={targets} />
          <div className="au-actions">
            <button type="button" className="btn btn-primary" disabled={Boolean(problem) || busy} onClick={() => onSave(trigger, actions)}>{busy ? "Saving…" : isNew ? "Save rule" : "Save changes"}</button>
            <button type="button" className="btn btn-light" onClick={() => setStep(2)}>Edit actions</button>
          </div>
        </div>
      )}
    </section>
  );
}

function Warnings({ actions, targets }: { actions: Action[]; targets: MoveTarget[] }) {
  const kinds = new Map<string, string>();
  for (const b of targets) for (const l of b.lists) kinds.set(l.id, l.kind);
  const toDone = actions.some((a) => (a.type === "move" || a.type === "copy") && a.list && kinds.get(a.list) === "done");
  const toReady = actions.some((a) => (a.type === "move" || a.type === "copy") && a.list && kinds.get(a.list) === "ready");
  return (
    <>
      {toDone && <p className="au-note">Cards that reach a Done list start the 15-day delete clock.</p>}
      {toReady && <p className="au-note">The Ready list only takes complete cards; for an incomplete card the rule stops and reports why.</p>}
      {actions.some((a) => a.type === "archive") && <p className="au-note">Archived cards start the 15-day delete clock.</p>}
    </>
  );
}

function Tabs({ groups, icons, value, onChange }: { groups: { id: string; name: string }[]; icons: Record<string, React.ReactNode>; value: string; onChange: (v: string) => void }) {
  return (
    <div className="au-tabs" role="tablist">
      {groups.map((g) => (
        <button key={g.id} type="button" role="tab" aria-selected={value === g.id} className={`au-tab${value === g.id ? " is-on" : ""}`} onClick={() => onChange(g.id)}>
          <span className="au-tab-icon">{icons[g.id]}</span>{g.name}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- one trigger template row
const TRIGGER_ROW: Record<TriggerType, { before: string; after?: string; hint?: string }> = {
  card_added_board: { before: "when a card is added to the board", hint: "Made here, copied here or moved in from another board." },
  card_added_list: { before: "when a card is added to list", hint: "Made in the list, copied into it or moved into it." },
  card_moved_into: { before: "when a card is moved into list", hint: "Only cards moved in from another list." },
  card_moved_out: { before: "when a card is moved out of list" },
  card_archived: { before: "when a card is archived" },
  card_unarchived: { before: "when a card is restored from the archive" },
  card_complete: { before: "when a card is marked complete" },
  card_incomplete: { before: "when a card is marked not complete" },
  label_added: { before: "when the", after: "label is added to a card" },
  label_removed: { before: "when the", after: "label is removed from a card" },
  member_added: { before: "when", after: "is added to a card" },
  member_removed: { before: "when", after: "is removed from a card" },
  due_set: { before: "when a due date is set on a card", hint: "Also when the date changes." },
  due_removed: { before: "when a due date is removed from a card" },
  item_checked: { before: "when a checklist item is checked" },
  checklist_done: { before: "when every checklist item on a card is done" },
  comment_added: { before: "when a comment is posted on a card" },
  link_added: { before: "when a link or file is added to a card", hint: "Reference videos, Frame.io links and attachments." },
  field_set: { before: "when the custom field", after: "is set on a card", hint: "Also when its value changes." },
};

function TriggerRow({ type, ctx, targets, initial, onPick }: { type: TriggerType; ctx: Ctx; targets: MoveTarget[]; initial?: Trigger; onPick: (t: Trigger) => void }) {
  const need = TRIGGERS[type].need;
  const [param, setParam] = useState(initial ? (initial.list ?? initial.label ?? initial.member ?? initial.field ?? "") : "");
  const [by, setBy] = useState<"anyone" | "me">(initial?.by ?? "anyone");
  const row = TRIGGER_ROW[type];
  const options: Option[] =
    need === "label" ? [{ value: "", label: "any" }, ...ctx.labels.map((l) => ({ value: l.id, label: l.name || "Unnamed label" }))]
    : need === "member" ? [{ value: "", label: "anyone" }, { value: "maker", label: "me", hint: "The rule's maker" }, ...ctx.people.map((p) => ({ value: p.id, label: p.name }))]
    : need === "field" ? [{ value: "", label: "any field" }, ...ctx.fields.map((f) => ({ value: f.id, label: f.name }))]
    : [];
  const ok = need !== "list" || Boolean(param);
  const pick = () => {
    const t: Trigger = { type, by };
    if (need && param) (t as Record<string, string>)[need] = param;
    onPick(t);
  };
  return (
    <div className={`au-row${initial ? " is-picked" : ""}`}>
      <div className="au-row-line">
        <span>{row.before}</span>
        {need === "list" && (
          <Select ariaLabel="List" size="sm" value={param} placeholder="Pick a list" onChange={setParam}
            options={(targets.find((b) => b.id === ctx.boardId)?.lists ?? []).map((l) => ({ value: l.id, label: l.name }))} />
        )}
        {need && need !== "list" && <Select ariaLabel={need} size="sm" value={param} onChange={setParam} options={options} />}
        {row.after && <span>{row.after}</span>}
        <span>by</span>
        <Select ariaLabel="By whom" size="sm" value={by} onChange={(v) => setBy(v as "anyone" | "me")}
          options={[{ value: "anyone", label: "anyone" }, { value: "me", label: "me", hint: "Only when the rule's maker does it" }]} />
      </div>
      {row.hint && <p className="au-row-hint">{row.hint}</p>}
      <button type="button" className="au-add" aria-label="Use this trigger" title="Use this trigger" disabled={!ok} onClick={pick}><IconPlus size={16} /></button>
    </div>
  );
}

// ---------------------------------------------------------------- one action template row
function ActionRow({ type, ctx, targets, trigger, disabled, onPick }: {
  type: ActionType; ctx: Ctx; targets: MoveTarget[]; trigger: Trigger; disabled: boolean; onPick: (a: Action) => void;
}) {
  const [board, setBoard] = useState(ctx.boardId);
  const [list, setList] = useState("");
  const [place, setPlace] = useState<"top" | "bottom">("top");
  const [label, setLabel] = useState("");
  const [member, setMember] = useState("");
  const [days, setDays] = useState(1);
  const [text, setText] = useState("");
  const watched = trigger.type === "card_added_list" || trigger.type === "card_moved_into" ? trigger.list : undefined;
  const boardLists = (targets.find((b) => b.id === board)?.lists ?? []).filter((l) => l.id !== watched);

  let line: React.ReactNode;
  let action: Action | null = null;
  switch (type) {
    case "move":
    case "copy":
      line = <>
        <span>{type} the card to the</span>
        <Select ariaLabel="Top or bottom" size="sm" value={place} onChange={(v) => setPlace(v as "top" | "bottom")} options={[{ value: "top", label: "top" }, { value: "bottom", label: "bottom" }]} />
        <span>of list</span>
        <Select ariaLabel="List" size="sm" value={boardLists.some((l) => l.id === list) ? list : ""} placeholder="Pick a list" onChange={setList}
          options={boardLists.map((l) => ({ value: l.id, label: l.name, hint: l.kind === "done" ? "Done list" : l.kind === "ready" ? "Ready list" : undefined }))} />
        <span>on board</span>
        <Select ariaLabel="Board" size="sm" value={board} onChange={(v) => { setBoard(v); setList(""); }}
          options={targets.map((b) => ({ value: b.id, label: b.id === ctx.boardId ? `${b.name} (this board)` : b.name }))} />
      </>;
      action = list && boardLists.some((l) => l.id === list) ? { type, list, place } : null;
      break;
    case "complete": line = <span>mark the card complete</span>; action = { type }; break;
    case "incomplete": line = <span>mark the card not complete</span>; action = { type }; break;
    case "archive": line = <span>archive the card</span>; action = { type }; break;
    case "add_label":
    case "remove_label":
      line = <>
        <span>{type === "add_label" ? "add the" : "remove the"}</span>
        <Select ariaLabel="Label" size="sm" value={label} placeholder="Pick a label" onChange={setLabel} options={ctx.labels.map((l) => ({ value: l.id, label: l.name || "Unnamed label" }))} />
        <span>label</span>
      </>;
      action = label ? { type, label } : null;
      break;
    case "add_member":
    case "remove_member":
      line = <>
        <span>{type === "add_member" ? "add" : "remove"}</span>
        <Select ariaLabel="Person" size="sm" value={member} placeholder="Pick a person" onChange={setMember}
          options={[{ value: "maker", label: "me", hint: "The rule's maker" }, ...ctx.people.map((p) => ({ value: p.id, label: p.name }))]} />
        <span>{type === "add_member" ? "to the card" : "from the card"}</span>
      </>;
      action = member ? { type, member } : null;
      break;
    case "set_due":
      line = <>
        <span>set the due date</span>
        <input className="au-num" type="number" min={0} max={365} value={days} aria-label="Days from now"
          onChange={(e) => setDays(Math.max(0, Math.min(365, Math.round(Number(e.target.value) || 0))))} />
        <span>{days === 1 ? "day" : "days"} from now</span>
      </>;
      action = { type, days };
      break;
    case "remove_due": line = <span>remove the due date</span>; action = { type }; break;
    case "comment":
      line = <>
        <span>post the comment</span>
        <input className="au-text" value={text} maxLength={1000} placeholder="Write the comment" aria-label="Comment text" onChange={(e) => setText(e.target.value)} />
      </>;
      action = text.trim() ? { type, text: text.trim() } : null;
      break;
  }
  const hint = type === "comment" ? "Posted as the rule's maker." : type === "copy" ? "Makes a new card; the original stays." : undefined;

  return (
    <div className="au-row">
      <div className="au-row-line">{line}</div>
      {hint && <p className="au-row-hint">{hint}</p>}
      <button type="button" className="au-add" aria-label="Add this action" title="Add this action" disabled={!action || disabled}
        onClick={() => { if (action) { onPick(action); setText(""); } }}><IconPlus size={16} /></button>
    </div>
  );
}
