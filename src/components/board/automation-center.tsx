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
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { deleteRule, loadRules, runRuleNow, saveRule, setRuleEnabled, type Rule } from "@/app/(app)/b/automation-actions";
import { loadTargets, type MoveTarget } from "@/app/(app)/b/card-actions";
import {
  IconAlert, IconArrowLeft, IconArrowRight, IconBoards, IconBolt, IconBulb, IconCalendar, IconCheck, IconCheckBox, IconChevron, IconClock, IconComment, IconCopy,
  IconFields, IconMove, IconPencil, IconPeople, IconPlus, IconSearch, IconSlate, IconTag, IconTrash,
} from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { Dialog } from "@/components/ui/core/dialog";
import { IconButton } from "@/components/ui/core/icon-button";
import { Select, type Option } from "@/components/ui/core/select";
import { Switch } from "@/components/ui/core/switch";
import { Tabs } from "@/components/ui/core/tabs";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import {
  ACTION_GROUPS, actionPieces, BUTTON_NAME_MAX, hourText, kindOf, MAX_ACTIONS, piecesText, ruleProblem, SCHEDULE_ACTION_GROUPS, TRIGGER_GROUPS, TRIGGERS, triggerPieces, WEEKDAYS,
  type Action, type ActionType, type EventTrigger, type Names, type Piece, type RuleKind, type Trigger,
} from "@/lib/automation";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { hueOf, type BoardLabel } from "@/lib/labels";
import { Ask } from "./card-parts";
import { useMessage } from "./use-message";

const NAV_ICON: Record<string, React.ReactNode> = {
  rule: <IconBolt size={18} />, schedule: <IconClock size={18} />, due: <IconCalendar size={18} />,
  card_button: <IconSlate size={18} />, board_button: <IconBoards size={18} />, help: <IconBulb size={18} />,
};

type Person = { id: string; name: string };
type Field = { id: string; name: string };
type Ctx = { boardId: string; meId: string; canManage: boolean; labels: BoardLabel[]; people: Person[]; fields: Field[] };

export function AutomationButton(props: { boardId: string; boardName: string; meId: string; canManage: boolean; labels: BoardLabel[]; people: Person[]; fields: Field[] }) {
  const [open, setOpen] = useState(false);
  const back = useRef<() => boolean>(() => false); // Esc goes from the rule being made back to the list first
  return (
    <>
      <IconButton size="md" label="Automation" icon={<IconBolt size={18} />} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} />
      <Dialog open={open} onClose={() => setOpen(false)} onEsc={() => back.current()} title="Automation" description={props.canManage ? "Managers and admins can create and change rules." : "Only managers and admins can change rules. You can see them here."} size="xl" className="bd-au-box">
        <AutomationCenter {...props} back={back} />
      </Dialog>
    </>
  );
}

const TRIGGER_TAB_ICON: Record<string, React.ReactNode> = {
  move: <IconArrowRight size={18} />, changes: <IconPencil size={18} />, dates: <IconClock size={18} />,
  checklists: <IconCheckBox size={18} />, content: <IconComment size={18} />, fields: <IconFields size={18} />,
};
const ACTION_TAB_ICON: Record<string, React.ReactNode> = {
  create: <IconPlus size={18} />, move: <IconMove size={18} />, status: <IconCheck size={18} />, labels: <IconTag size={18} />,
  members: <IconPeople size={18} />, dates: <IconCalendar size={18} />, comment: <IconComment size={18} />,
};

function AutomationCenter({ boardId, meId, canManage, labels, people, fields, back }: Ctx & { back: React.RefObject<() => boolean> }) {
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [targets, setTargets] = useState<MoveTarget[]>([]);
  const [view, setView] = useState<RuleKind | "help">("rule");
  const [editing, setEditing] = useState<{ id?: string; kind: RuleKind; trigger: Trigger | null; actions: Action[] } | null>(null);
  const [query, setQuery] = useState("");
  const [say, message] = useMessage();
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const reload = () => Promise.all([loadRules(boardId), loadTargets()]).then(([r, t]) => { setRules(r); setTargets(t); });
  useEffect(() => { void reload(); }, [boardId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    back.current = () => { if (!editing) return false; setEditing(null); return true; };
    return () => { back.current = () => false; };
  }, [back, editing]);

  const names = useNames(targets, labels, people, fields, boardId);
  const namesFor = (r: Rule): Names => ({ ...names, makerName: r.createdBy === meId ? "you" : r.createdByName });

  const save = (trigger: Trigger, actions: Action[], id?: string) => start(async () => {
    const r = await saveRule(boardId, trigger, actions, id);
    if (!r.ok) { say(false, r.error); return; }
    say(true, id ? "Rule saved." : "Rule created. It runs from now on.");
    setEditing(null);
    await reload();
  });

  const toggle = (r: Rule) => {
    setRules((cur) => cur?.map((x) => (x.id === r.id ? { ...x, enabled: !r.enabled } : x)) ?? cur);
    start(async () => {
      const res = await setRuleEnabled(r.id, !r.enabled);
      if (!res.ok) { say(false, res.error); await reload(); }
    });
  };

  const remove = (r: Rule) => start(async () => {
    const res = await deleteRule(r.id);
    setConfirmDel(null);
    if (!res.ok) { say(false, res.error); return; }
    setRules((cur) => cur?.filter((x) => x.id !== r.id) ?? cur);
    say(true, "Rule deleted.");
  });

  const runNow = (r: Rule) => start(async () => {
    const res = await runRuleNow(r.id);
    if (!res.ok) { say(false, res.error); await reload(); return; }
    say(true, `Ran now: ${res.n} card${res.n === 1 ? "" : "s"}.`);
    await reload();
  });
  const fresh = (kind: RuleKind): { kind: RuleKind; trigger: Trigger | null; actions: Action[] } => ({
    kind,
    trigger: kind === "schedule" ? { type: "schedule", by: "anyone", every: "day", hour: 9 }
      : kind === "due" ? { type: "due", by: "anyone", amount: 1, unit: "days", when: "before", open_only: true }
      : kind === "card_button" ? { type: "card_button", by: "anyone", name: "" }
      : kind === "board_button" ? { type: "board_button", by: "anyone", name: "" } : null,
    actions: [],
  });
  const ofKind = (k: RuleKind) => (rules ?? []).filter((r) => kindOf(r.trigger) === k);
  const HEAD: Record<RuleKind, [string, string]> = {
    rule: ["Rules", "When something happens on this board, do something to the card."],
    schedule: ["Scheduled", "Every day, week or month at a set hour, change the cards in a list or create a card."],
    due: ["Due date", "A set time before or after a card's due date, do something to that card."],
    card_button: ["Card buttons", "Buttons on every card of this board. Pressing one runs its actions on that card."],
    board_button: ["Board buttons", "Buttons in the board bar. Pressing one runs its actions on the cards of a list, or creates a card."],
  };
  const text = (r: Rule) => [piecesText(triggerPieces(r.trigger, namesFor(r))), ...r.actions.map((a) => piecesText(actionPieces(a, namesFor(r))))].join(" ");
  const kind: RuleKind = view === "help" ? "rule" : view;
  const mine = ofKind(kind);
  const shown = mine.filter((r) => !query.trim() || text(r).toLowerCase().includes(query.trim().toLowerCase()));

  const CREATE: Record<RuleKind, string> = {
    rule: "Create rule", schedule: "Create scheduled rule", due: "Create due date rule", card_button: "Create card button", board_button: "Create board button",
  };
  const NONE: Record<RuleKind, [string, string]> = {
    rule: ["No rules on this board yet", "For example: when a card is added to Thumbnail Requests, move it to the top of To Do on the graphics board and add the Urgent label."],
    schedule: ["No scheduled rules yet", "For example: every Monday at 09:00, create a card titled Weekly planning in Ideas."],
    due: ["No due date rules yet", "For example: one day before a card is due, add the Urgent label and post a reminder comment."],
    card_button: ["No card buttons yet", "For example: a button Send to Review that moves the card to Review, adds you and sets the due date two days ahead."],
    board_button: ["No board buttons yet", "For example: a button Plan the week that creates a card titled Weekly planning in Ideas."],
  };
  const nav = (k: RuleKind | "help", name: string, n = 0) => (
    <button key={k} type="button" className="bd-au-nav" aria-current={view === k || undefined} onClick={() => { setView(k); setEditing(null); setQuery(""); setConfirmDel(null); }}>
      {NAV_ICON[k]}<span>{name}</span>{n > 0 && <span className="bd-count">{n}</span>}
    </button>
  );

  return (
    <div className="bd-au">
      <nav className="bd-au-side" aria-label="Automation">
        <p className="ui-row-label">Automations</p>
        {(["rule", "schedule", "due"] as RuleKind[]).map((k) => nav(k, HEAD[k][0], ofKind(k).length))}
        <p className="ui-row-label">Custom buttons</p>
        {(["card_button", "board_button"] as RuleKind[]).map((k) => nav(k, HEAD[k][0], ofKind(k).length))}
        <p className="ui-row-label">More</p>
        {nav("help", "How rules work")}
      </nav>

      {/* the keyboard starts here, not in the search field */}
      <div className="bd-au-main" key={editing ? "build" : view} tabIndex={-1} data-autofocus="">
        {view === "help" ? (
          <section className="bd-au-help">
            <h3>How rules work</h3>
            <p>A rule watches this board and changes the card for you. The eight points below cover everything it can and cannot do.</p>
            <ol>
              <li><b>Trigger.</b> Something that happens on this board: a card added, moved, archived, completed; a label or member added or removed; a due date set; a checklist finished; a comment or link added; a custom field set. Pick <em>by anyone</em>, or <em>by me</em> to run it only when the rule&apos;s maker does it.</li>
              <li><b>Actions.</b> Up to six, run in order on that card: move or copy it (this or another board you can edit), mark it complete or not, archive it, add or remove a label or a person, set or remove the due date, or post a comment as the rule&apos;s maker.</li>
              <li><b>Always on.</b> Rules run in the database, so they work however the change was made, even when nobody has the board open. A rule&apos;s actions can trigger other rules, up to a few steps.</li>
              <li><b>Safe.</b> If a rule cannot run (a list was archived, its maker lost access, the Ready list refuses an incomplete card), your own change still happens. The rule shows the reason and its maker gets a notification.</li>
              <li><b>Scheduled</b> rules run every day, on chosen weekdays or on a day of the month, at the hour you pick (India time, within 15 minutes). Their actions change every open card in one list, and they can create a new card. Managers can press <em>Run now</em> to try one.</li>
              <li><b>Due date</b> rules run once per card when its due date is the chosen time away (checked every 15 minutes), for example one day before. Changing the due date lets the rule run again for the new date.</li>
              <li><b>Card buttons</b> appear on every card of this board, under Buttons. <b>Board buttons</b> appear in the board bar. Anyone who can edit the board can press them; the actions run with the rights of the button&apos;s maker. If a press cannot finish, nothing changes and the reason is shown.</li>
              <li><b>Moving to another board</b> gives the card that board&apos;s next number, and drops labels and members that do not belong there.</li>
            </ol>
          </section>
        ) : editing ? (
          <Builder
            key={editing.id ?? `new-${editing.kind}`}
            start={editing}
            targets={targets}
            ctx={{ boardId, meId, canManage, labels, people, fields }}
            names={{ ...names, makerName: "you" }}
            busy={pending}
            onCancel={() => setEditing(null)}
            onSave={(t, a) => save(t, a, editing.id)}
          />
        ) : (
          <>
            <header className="bd-au-head">
              <div>
                <h3>{HEAD[kind][0]}</h3>
                <p>{HEAD[kind][1]}</p>
              </div>
              {canManage && mine.length > 0 && <Button size="md" kind="primary" icon={<IconPlus size={16} />} onClick={() => setEditing(fresh(kind))}>{CREATE[kind]}</Button>}
            </header>
            {mine.length > 0 && (
              <label className="bd-au-search"><IconSearch size={16} />
                <input className="ui-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search rules" aria-label="Search rules" />
              </label>
            )}

            {rules === null ? <SkeletonRows rows={4} label="Loading rules" />
              : mine.length === 0 ? (
                <div className="bd-au-none">
                  <span aria-hidden="true">{NAV_ICON[kind]}</span>
                  <b>{NONE[kind][0]}</b>
                  <p>{NONE[kind][1]}</p>
                  {canManage && <Button size="md" kind="primary" icon={<IconPlus size={16} />} onClick={() => setEditing(fresh(kind))}>{CREATE[kind]}</Button>}
                </div>
              ) : shown.length === 0 ? <p className="bd-none">No rule matches “{query}”.</p>
              : (
                <ul className="bd-rules">
                  {shown.map((r) => (
                    <li key={r.id} data-off={!r.enabled || undefined}>
                      <div className="bd-rule-top">
                        <RuleSentence trigger={r.trigger} actions={r.actions} names={namesFor(r)} />
                        {canManage && (
                          <div className="bd-rule-acts">
                            <IconButton outlined label="Edit" icon={<IconPencil size={16} />} onClick={() => setEditing({ id: r.id, kind: kindOf(r.trigger), trigger: r.trigger, actions: r.actions })} />
                            <IconButton outlined label="Duplicate" icon={<IconCopy size={16} />} onClick={() => setEditing({ kind: kindOf(r.trigger), trigger: r.trigger, actions: r.actions })} />
                            <IconButton outlined label="Delete" icon={<IconTrash size={16} />} onClick={() => setConfirmDel(r.id)} />
                          </div>
                        )}
                      </div>
                      {r.lastError && <p className="bd-rule-error"><IconAlert size={16} /> Last time it could not run: {r.lastError}</p>}
                      {confirmDel === r.id && <Ask yes="Delete rule" busy={pending} onNo={() => setConfirmDel(null)} onYes={() => remove(r)}>Delete this rule? It stops running straight away.</Ask>}
                      <div className="bd-rule-foot">
                        <Switch label={r.enabled ? "On for this board" : "Off"} checked={r.enabled} disabled={!canManage || pending} onChange={() => toggle(r)} />
                        <small>
                          By {r.createdBy === meId ? "you" : r.createdByName}
                          {r.runCount > 0 && <> · ran {r.runCount} time{r.runCount === 1 ? "" : "s"}</>}
                          {r.lastRunAt && <> · last <time dateTime={r.lastRunAt} title={fmtDateTime(r.lastRunAt)}>{fmtAgo(r.lastRunAt)}</time></>}
                        </small>
                        {canManage && kindOf(r.trigger) === "schedule" && (
                          <Button size="sm" icon={<IconBolt size={16} />} disabled={pending || !r.enabled} title={r.enabled ? "Run this rule once now" : "Switch the rule on first"} onClick={() => runNow(r)}>Run now</Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
          </>
        )}
      </div>
      {message}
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
        : p.tone === "label" ? <span key={i} className={`bd-word lbl lc-${p.color ?? "none"} lh-${hueOf((p.color ?? "none") as BoardLabel["color"])}`}>{p.chip}</span>
        : <span key={i} className="bd-word" data-tone={p.tone}>{p.chip}</span>)}
    </>
  );
}

function RuleSentence({ trigger, actions, names }: { trigger: Trigger; actions: Action[]; names: Names }) {
  return (
    <div className="bd-sentence">
      <p><Pieces pieces={triggerPieces(trigger, names)} /></p>
      <ol>
        {actions.map((a, i) => <li key={i}><Pieces pieces={actionPieces(a, names)} /></li>)}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------- builder
function Builder({ start, targets, ctx, names, busy, onCancel, onSave }: {
  start: { id?: string; kind: RuleKind; trigger: Trigger | null; actions: Action[] }; targets: MoveTarget[]; ctx: Ctx; names: Names;
  busy: boolean; onCancel: () => void; onSave: (t: Trigger, a: Action[]) => void;
}) {
  const [trigger, setTrigger] = useState<Trigger | null>(start.trigger);
  const [actions, setActions] = useState<Action[]>(start.actions);
  const [step, setStep] = useState<1 | 2 | 3>(start.trigger && start.actions.length ? 3 : start.trigger && start.kind === "rule" ? 2 : 1);
  const [tTab, setTTab] = useState(TRIGGER_GROUPS.find((g) => g.items.some((t) => t === start.trigger?.type))?.id ?? "move");
  const [aTab, setATab] = useState(start.kind === "schedule" || start.kind === "board_button" ? "create" : "move");
  const problem = ruleProblem(trigger, actions);
  const isNew = !start.id;
  const mode = start.kind;
  const actionGroups = mode === "schedule" || mode === "board_button" ? SCHEDULE_ACTION_GROUPS : ACTION_GROUPS;

  const stepName = { 1: mode === "rule" ? "Select trigger" : mode === "schedule" ? "Set the schedule" : mode === "due" ? "Set the timing" : "Name the button", 2: "Select actions", 3: "Review and save" };
  const forms = { t: trigger, lists: targets.find((b) => b.id === ctx.boardId)?.lists ?? [], onChange: setTrigger, onNext: () => setStep(2) };

  return (
    <>
      <header className="bd-au-head">
        <IconButton size="md" tooltip={false} label="Back to rules" icon={<IconArrowLeft size={18} />} onClick={onCancel} />
        <h3>{isNew ? (mode === "schedule" ? "Create a scheduled rule" : mode === "due" ? "Create a due date rule"
          : mode === "card_button" ? "Create a card button" : mode === "board_button" ? "Create a board button" : "Create a rule")
          : mode === "card_button" || mode === "board_button" ? "Edit button" : "Edit rule"}</h3>
        <Button size="md" onClick={onCancel}>Cancel</Button>
        <Button size="md" kind="primary" loading={busy} disabled={Boolean(problem)} onClick={() => trigger && onSave(trigger, actions)}>Save</Button>
      </header>

      <ol className="bd-steps" aria-label="Steps">
        {([1, 2, 3] as const).map((n) => {
          const done = (n === 1 && trigger) || (n === 2 && actions.length > 0);
          const reachable = n === 1 || (n === 2 && trigger) || (n === 3 && trigger && actions.length > 0);
          return (
            <li key={n}>
              <button type="button" aria-current={step === n ? "step" : undefined} data-done={(done && step !== n) || undefined} disabled={!reachable} onClick={() => setStep(n)}>
                <span>{done && step !== n ? <IconCheck size={14} /> : n}</span>{stepName[n]}
              </button>
              {n < 3 && <IconChevron size={16} aria-hidden="true" />}
            </li>
          );
        })}
      </ol>

      {step === 1 && mode === "schedule" && forms.t && <ScheduleForm {...forms} t={forms.t} />}
      {step === 1 && mode === "due" && forms.t && <DueForm {...forms} t={forms.t} />}
      {step === 1 && (mode === "card_button" || mode === "board_button") && forms.t && <ButtonForm {...forms} t={forms.t} board={mode === "board_button"} />}
      {step === 1 && mode === "rule" && (
        <>
          <GroupTabs label="Kind of trigger" groups={TRIGGER_GROUPS} icons={TRIGGER_TAB_ICON} value={tTab} onChange={setTTab} />
          <div className="bd-lines">
            {TRIGGER_GROUPS.find((g) => g.id === tTab)!.items.map((type) => (
              <TriggerRow key={type} type={type} ctx={ctx} targets={targets} initial={trigger?.type === type ? trigger : undefined}
                onPick={(t) => { setTrigger(t); setStep(2); }} />
            ))}
          </div>
        </>
      )}

      {step === 2 && trigger && (
        <>
          <div className="bd-so-far">
            <span className="ui-tag" data-tone="bad">{mode === "rule" ? "Trigger" : mode === "card_button" || mode === "board_button" ? "Button" : "When"}</span>
            <p><Pieces pieces={triggerPieces(trigger, names)} /></p>
            <Button size="sm" onClick={() => setStep(1)}>Change</Button>
          </div>
          {actions.length > 0 && (
            <ol className="bd-so-far-list" aria-label="Actions so far">
              {actions.map((a, i) => (
                <li key={i} className="bd-so-far">
                  <span className="ui-tag" data-tone="bad">{i + 1}</span>
                  <p><Pieces pieces={actionPieces(a, names)} /></p>
                  <IconButton className="bd-up" label="Move up" icon={<IconChevron size={16} />} disabled={i === 0}
                    onClick={() => setActions((cur) => { const n = [...cur]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; })} />
                  <IconButton label="Remove" icon={<IconTrash size={16} />} onClick={() => setActions((cur) => cur.filter((_, j) => j !== i))} />
                </li>
              ))}
            </ol>
          )}
          <div className="bd-au-sub">
            <h4>{actions.length ? "Add another action" : "Select action"}{actions.length >= MAX_ACTIONS && <small> (up to {MAX_ACTIONS})</small>}</h4>
            {actions.length > 0 && <Button size="md" kind="primary" iconEnd={<IconArrowRight size={16} />} onClick={() => setStep(3)}>Next: review</Button>}
          </div>
          {(mode === "schedule" || mode === "board_button") && !trigger.list && <p className="bd-note">No list is picked in step 1, so only Create a card can be used. Pick a list there to change its cards.</p>}
          <GroupTabs label="Kind of action" groups={actionGroups} icons={ACTION_TAB_ICON} value={aTab} onChange={setATab} />
          <div className="bd-lines">
            {(actionGroups.find((g) => g.id === aTab) ?? actionGroups[0]).items.map((type) => (
              <ActionRow key={type} type={type} ctx={ctx} targets={targets} trigger={trigger} disabled={actions.length >= MAX_ACTIONS}
                onPick={(a) => setActions((cur) => [...cur, a])} />
            ))}
          </div>
        </>
      )}

      {step === 3 && trigger && (
        <>
          <div className="bd-review"><RuleSentence trigger={trigger} actions={actions} names={names} /></div>
          {problem && <p className="bd-note">{problem}</p>}
          <Warnings actions={actions} targets={targets} />
          <div className="cd-acts">
            <Button onClick={() => setStep(2)}>Edit actions</Button>
            <Button kind="primary" loading={busy} disabled={Boolean(problem)} onClick={() => onSave(trigger, actions)}>{isNew ? "Save rule" : "Save changes"}</Button>
          </div>
        </>
      )}
    </>
  );
}

function Warnings({ actions, targets }: { actions: Action[]; targets: MoveTarget[] }) {
  const kinds = new Map<string, string>();
  for (const b of targets) for (const l of b.lists) kinds.set(l.id, l.kind);
  const toDone = actions.some((a) => (a.type === "move" || a.type === "copy") && a.list && kinds.get(a.list) === "done");
  const toReady = actions.some((a) => (a.type === "move" || a.type === "copy") && a.list && kinds.get(a.list) === "ready");
  return (
    <>
      {toDone && <p className="bd-note">Cards that reach a Done list start the 15-day delete clock.</p>}
      {toReady && <p className="bd-note">The Ready list only takes complete cards; for an incomplete card the rule stops and reports why.</p>}
      {actions.some((a) => a.type === "archive") && <p className="bd-note">Archived cards start the 15-day delete clock.</p>}
    </>
  );
}

function GroupTabs({ label, groups, icons, value, onChange }: { label: string; groups: { id: string; name: string }[]; icons: Record<string, React.ReactNode>; value: string; onChange: (v: string) => void }) {
  return (
    <div className="bd-kinds" role="tablist" aria-label={label}>
      {groups.map((g) => <button key={g.id} type="button" role="tab" aria-selected={value === g.id} onClick={() => onChange(g.id)}>{icons[g.id]}<span>{g.name}</span></button>)}
    </div>
  );
}

/** One ready-made sentence with its choices, and the button that uses it. */
function Line({ children, hint, picked = false, label, disabled, onAdd }: { children: React.ReactNode; hint?: string; picked?: boolean; label: string; disabled: boolean; onAdd: () => void }) {
  return (
    <div className="bd-line" data-picked={picked || undefined}>
      <div>
        <div className="bd-line-words">{children}</div>
        {hint && <small>{hint}</small>}
      </div>
      <IconButton size="md" outlined label={label} icon={<IconPlus size={18} />} disabled={disabled} onClick={onAdd} />
    </div>
  );
}

// ---------------------------------------------------------------- one trigger template row
// Scheduled and Due date rules have their own forms (ScheduleForm, DueForm), not template rows.
const TRIGGER_ROW: Record<EventTrigger, { before: string; after?: string; hint?: string }> = {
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

function TriggerRow({ type, ctx, targets, initial, onPick }: { type: EventTrigger; ctx: Ctx; targets: MoveTarget[]; initial?: Trigger; onPick: (t: Trigger) => void }) {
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
    if (need && param) Object.assign(t, { [need]: param });
    onPick(t);
  };
  return (
    <Line label="Use this trigger" hint={row.hint} picked={Boolean(initial)} disabled={!ok} onAdd={pick}>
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
    </Line>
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
        <input className="ui-input bd-num" type="number" min={0} max={365} value={days} aria-label="Days from now"
          onChange={(e) => setDays(Math.max(0, Math.min(365, Math.round(Number(e.target.value) || 0))))} />
        <span>{days === 1 ? "day" : "days"} from now</span>
      </>;
      action = { type, days };
      break;
    case "remove_due": line = <span>remove the due date</span>; action = { type }; break;
    case "create_card":
      line = <>
        <span>create a card titled</span>
        <input className="ui-input bd-words-input" value={text} maxLength={100} placeholder="Card title" aria-label="New card title" onChange={(e) => setText(e.target.value)} />
        <span>in list</span>
        <Select ariaLabel="List" size="sm" value={boardLists.some((l) => l.id === list) ? list : ""} placeholder="Pick a list" onChange={setList}
          options={boardLists.filter((l) => l.kind === "normal").map((l) => ({ value: l.id, label: l.name }))} />
        <span>on board</span>
        <Select ariaLabel="Board" size="sm" value={board} onChange={(v) => { setBoard(v); setList(""); }}
          options={targets.map((b) => ({ value: b.id, label: b.id === ctx.boardId ? `${b.name} (this board)` : b.name }))} />
      </>;
      action = text.trim() && !/[<>]/.test(text) && list && boardLists.some((l) => l.id === list) ? { type, list, text: text.trim() } : null;
      break;
    case "comment":
      line = <>
        <span>post the comment</span>
        <input className="ui-input bd-words-input" value={text} maxLength={1000} placeholder="Write the comment" aria-label="Comment text" onChange={(e) => setText(e.target.value)} />
      </>;
      action = text.trim() ? { type, text: text.trim() } : null;
      break;
  }
  const hint = type === "comment" ? "Posted as the rule's maker." : type === "copy" ? "Makes a new card; the original stays."
    : type === "create_card" ? "Made by the rule's maker, at the bottom of the list." : undefined;

  return (
    <Line label="Add this action" hint={hint} disabled={!action || disabled} onAdd={() => { if (action) { onPick(action); setText(""); } }}>{line}</Line>
  );
}

// ---------------------------------------------------------------- step 1 for Scheduled and Due date rules
type ListOpt = { id: string; name: string; kind: string };
const HOURS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: hourText(h) }));

function ScheduleForm({ t, lists, onChange, onNext }: { t: Trigger; lists: ListOpt[]; onChange: (t: Trigger) => void; onNext: () => void }) {
  const set = (p: Partial<Trigger>) => onChange({ ...t, ...p });
  const ok = !(t.every === "week" && !(t.days ?? []).length);
  return (
    <>
      <div className="bd-set">
        <div className="bd-set-row">
          <b>Repeat</b>
          <Tabs label="How often" value={t.every ?? "day"} items={[{ value: "day", label: "Every day" }, { value: "week", label: "Every week" }, { value: "month", label: "Every month" }]}
            onChange={(v) => { const e = v as "day" | "week" | "month"; set({ every: e, days: e === "week" ? (t.days?.length ? t.days : [1]) : undefined, day: e === "month" ? t.day ?? 1 : undefined }); }} />
        </div>
        {t.every === "week" && (
          <div className="bd-set-row">
            <b>On</b>
            <div className="cd-days" role="group" aria-label="Days of the week">
              {WEEKDAYS.map((d, i) => {
                const on = (t.days ?? []).includes(i + 1);
                return <button key={d} type="button" aria-pressed={on}
                  onClick={() => set({ days: on ? (t.days ?? []).filter((x) => x !== i + 1) : [...(t.days ?? []), i + 1].sort() })}>{d}</button>;
              })}
            </div>
          </div>
        )}
        {t.every === "month" && (
          <div className="bd-set-row">
            <b>On day</b>
            <Select ariaLabel="Day of the month" size="sm" value={String(t.day ?? 1)} onChange={(v) => set({ day: Number(v) })}
              options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} />
            <small>Days 1 to 28, so every month has it.</small>
          </div>
        )}
        <div className="bd-set-row">
          <b>At</b>
          <Select ariaLabel="Hour" size="sm" value={String(t.hour ?? 9)} onChange={(v) => set({ hour: Number(v) })} options={HOURS} />
          <small>India time. Runs within 15 minutes of the hour.</small>
        </div>
        <div className="bd-set-row">
          <b>Cards in</b>
          <Select ariaLabel="List" size="sm" value={t.list ?? ""} onChange={(v) => set({ list: v || undefined })}
            options={[{ value: "", label: "No list (only create cards)" }, ...lists.map((l) => ({ value: l.id, label: l.name }))]} />
          <small>The actions change every open card in this list.</small>
        </div>
      </div>
      <div className="cd-acts"><Button kind="primary" iconEnd={<IconArrowRight size={16} />} disabled={!ok} onClick={onNext}>Next: actions</Button></div>
    </>
  );
}

function DueForm({ t, lists, onChange, onNext }: { t: Trigger; lists: ListOpt[]; onChange: (t: Trigger) => void; onNext: () => void }) {
  const set = (p: Partial<Trigger>) => onChange({ ...t, ...p });
  return (
    <>
      <div className="bd-set">
        <div className="bd-set-row">
          <b>When a card is</b>
          <input className="ui-input bd-num" type="number" min={0} max={365} value={t.amount ?? 1} aria-label="How many"
            onChange={(e) => set({ amount: Math.max(0, Math.min(365, Math.round(Number(e.target.value) || 0))) })} />
          <Select ariaLabel="Hours or days" size="sm" value={t.unit ?? "days"} onChange={(v) => set({ unit: v as "hours" | "days" })}
            options={[{ value: "hours", label: "hours" }, { value: "days", label: "days" }]} />
          <Select ariaLabel="Before or after" size="sm" value={t.when ?? "before"} onChange={(v) => set({ when: v as "before" | "after" })}
            options={[{ value: "before", label: "before" }, { value: "after", label: "after" }]} />
          <span>its due date</span>
        </div>
        <div className="bd-set-row">
          <b>Only in</b>
          <Select ariaLabel="List" size="sm" value={t.list ?? ""} onChange={(v) => set({ list: v || undefined })}
            options={[{ value: "", label: "any list" }, ...lists.map((l) => ({ value: l.id, label: l.name }))]} />
        </div>
        <div className="bd-set-row">
          <b>Skip</b>
          <div className="bd-ticks"><label><input type="checkbox" className="bd-check" checked={t.open_only !== false} onChange={(e) => set({ open_only: e.target.checked })} />Cards marked complete</label></div>
        </div>
        <small>Checked every 15 minutes. Runs once per card for each due date; moving the due date lets it run again.</small>
      </div>
      <div className="cd-acts"><Button kind="primary" iconEnd={<IconArrowRight size={16} />} onClick={onNext}>Next: actions</Button></div>
    </>
  );
}

function ButtonForm({ t, board, lists, onChange, onNext }: { t: Trigger; board: boolean; lists: ListOpt[]; onChange: (t: Trigger) => void; onNext: () => void }) {
  const set = (p: Partial<Trigger>) => onChange({ ...t, ...p });
  const name = t.name ?? "";
  const ok = name.trim().length > 0 && !/[<>]/.test(name);
  return (
    <>
      <div className="bd-set">
        <div className="bd-set-row">
          <b>Button name</b>
          <input className="ui-input bd-words-input" value={name} maxLength={BUTTON_NAME_MAX} placeholder={board ? "For example Plan the week" : "For example Send to Review"}
            aria-label="Button name" autoFocus onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div className="bd-set-row">
          <b>Preview</b>
          <span className="bd-button-look" data-board={board || undefined}><IconBolt size={16} /> {name.trim() || "Button"}</span>
          <small>{board ? "Shown in the board bar." : "Shown on every card of this board, under Buttons."}</small>
        </div>
        {board && (
          <div className="bd-set-row">
            <b>Cards in</b>
            <Select ariaLabel="List" size="sm" value={t.list ?? ""} onChange={(v) => set({ list: v || undefined })}
              options={[{ value: "", label: "No list (only create cards)" }, ...lists.map((l) => ({ value: l.id, label: l.name }))]} />
            <small>The actions change every open card in this list.</small>
          </div>
        )}
      </div>
      <div className="cd-acts"><Button kind="primary" iconEnd={<IconArrowRight size={16} />} disabled={!ok} onClick={onNext}>Next: actions</Button></div>
    </>
  );
}
