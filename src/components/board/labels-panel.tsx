"use client";

// Phase 4.7A: the Labels popup. Three views in one panel:
//  - list: search, the board's labels (tick to add to the card, pencil to
//    edit), Create a new label, Show more labels (after 8), colourblind mode.
//  - edit / create: live preview, title, a 5 x 6 colour grid, Remove colour,
//    Save, Delete.
//  - delete: says how many cards use the label; Delete removes it from all of
//    them, with Undo for 8 seconds (same label, same cards).
// Used on the card (with ticks), in quick edit, and in the board menu
// (cardId omitted: manage only). The database decides who may change what.
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setCardLabel } from "@/app/(app)/b/card-actions";
import { deleteLabelWithUndo, labelUsage, restoreLabel, saveLabel, setLabelPatterns, type DeletedLabel } from "@/app/(app)/b/label-actions";
import { IconBack, IconCheck, IconClose, IconPencil } from "@/components/icons";
import { colorName, hueOf, LABEL_COLORS, type BoardLabel, type LabelColor } from "@/lib/labels";
import { LabelChip, patternsOn } from "./card-labels";

const FIRST = 8;
const UNDO_MS = 8000;

type View = { kind: "list" } | { kind: "edit"; label: BoardLabel | null } | { kind: "delete"; label: BoardLabel; uses: number | null };

export function LabelsPanel({ boardId, labels, cardId, selected = [], canEdit, onClose, onDone, onFail }: {
  boardId: string;
  labels: BoardLabel[];
  cardId?: string; // omitted in the board menu: manage labels only
  selected?: string[];
  canEdit: boolean;
  onClose?: () => void;
  onDone: (text: string) => void;
  onFail: (text: string) => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [view, setView] = useState<View>({ kind: "list" });
  const [items, setItems] = useState(labels);
  useEffect(() => setItems(labels), [labels]);
  const selKey = selected.join(",");
  const [on, setOn] = useState(() => new Set(selected));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setOn(new Set(selected)), [selKey]);
  const [q, setQ] = useState("");
  const [more, setMore] = useState(false);
  const [patterns, setPatterns] = useState(false);
  useEffect(() => setPatterns(patternsOn()), []);
  const [undo, setUndo] = useState<DeletedLabel | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [undo]);

  const root = useRef<HTMLDivElement>(null);
  // Focus the first field of each view once the popup is visible (it is
  // hidden for one frame while it measures itself, so autoFocus would miss).
  useEffect(() => {
    const id = requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus());
    return () => cancelAnimationFrame(id);
  }, [view.kind]);
  // Keep Tab inside the popup (focus trap).
  const trap = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab" || !root.current) return;
    const f = [...root.current.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), [tabindex='0']")];
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const toggle = (l: BoardLabel) => {
    if (!cardId || !canEdit) return;
    const next = !on.has(l.id);
    const s = new Set(on);
    if (next) s.add(l.id); else s.delete(l.id);
    setOn(s);
    start(async () => {
      const r = await setCardLabel(cardId, l.id, next);
      if (!r.ok) {
        const back = new Set(s);
        if (next) back.delete(l.id); else back.add(l.id);
        setOn(back);
        onFail(r.error);
        return;
      }
      router.refresh();
    });
  };

  const togglePatterns = () => {
    const next = !patterns;
    setPatterns(next);
    document.documentElement.classList.toggle("cb-labels", next);
    start(async () => {
      const r = await setLabelPatterns(next);
      if (!r.ok) {
        setPatterns(!next);
        document.documentElement.classList.toggle("cb-labels", !next);
        onFail(r.error);
      } else onDone(next ? "Colourblind friendly mode is on." : "Colourblind friendly mode is off.");
    });
  };

  const doUndo = () => {
    const d = undo;
    if (!d) return;
    setUndo(null);
    start(async () => {
      const r = await restoreLabel(d);
      if (!r.ok) return onFail(r.error);
      setItems((cur) => [...cur.filter((x) => x.id !== d.id), { id: d.id, name: d.name, color: d.color }]);
      if (cardId && d.cardIds.includes(cardId)) setOn((cur) => new Set([...cur, d.id]));
      onDone("Label restored.");
      router.refresh();
    });
  };

  // ---------------------------------------------------------------- views
  let title = "Labels";
  let back: (() => void) | null = null;
  let body: React.ReactNode;

  if (view.kind === "edit") {
    title = view.label ? "Edit label" : "Create label";
    back = () => setView({ kind: "list" });
    body = (
      <LabelEditor
        key={view.label?.id ?? "new"}
        label={view.label}
        busy={pending}
        onSave={(name, color) => start(async () => {
          const r = await saveLabel({ boardId, labelId: view.label?.id, name, color });
          if (!r.ok) return onFail(r.error);
          setItems((cur) => (view.label ? cur.map((x) => (x.id === r.label.id ? r.label : x)) : [...cur, r.label]));
          if (!view.label && cardId) {
            // A label created from a card goes straight onto it.
            const t = await setCardLabel(cardId, r.label.id, true);
            if (t.ok) setOn((cur) => new Set([...cur, r.label.id]));
          }
          onDone(view.label ? "Label saved." : cardId ? "Label created and added." : "Label created.");
          setView({ kind: "list" });
          router.refresh();
        })}
        onDelete={view.label ? () => {
          const l = view.label!;
          setView({ kind: "delete", label: l, uses: null });
          void labelUsage(l.id).then((n) => setView((v) => (v.kind === "delete" && v.label.id === l.id ? { ...v, uses: n } : v)));
        } : undefined}
      />
    );
  } else if (view.kind === "delete") {
    title = "Delete label?";
    back = () => setView({ kind: "edit", label: view.label });
    const n = view.uses;
    body = (
      <div className="lp-confirm">
        <div className="lp-preview"><LabelChip name={view.label.name} color={view.label.color} className="lbl-lg" /></div>
        <p>
          {n === null ? "Counting the cards that use this label…"
            : n === 0 ? "No card uses this label."
            : `This label is on ${n} card${n === 1 ? "" : "s"}. Deleting it removes it from ${n === 1 ? "that card" : "all of them"}.`}
        </p>
        <p className="muted-sm">You can undo for a few seconds.</p>
        <button
          type="button"
          className="btn btn-danger lp-wide"
          data-autofocus
          disabled={pending || n === null}
          onClick={() => start(async () => {
            const r = await deleteLabelWithUndo(view.label.id);
            if (!r.ok) return onFail(r.error);
            setItems((cur) => cur.filter((x) => x.id !== view.label.id));
            setOn((cur) => { const s = new Set(cur); s.delete(view.label.id); return s; });
            setUndo(r.deleted);
            setView({ kind: "list" });
            router.refresh();
          })}
        >
          Delete
        </button>
      </div>
    );
  } else {
    body = (
      <LabelList
        items={items}
        on={on}
        q={q}
        setQ={setQ}
        more={more}
        setMore={setMore}
        withTicks={Boolean(cardId)}
        canEdit={canEdit}
        busy={pending}
        patterns={patterns}
        onToggle={toggle}
        onEdit={(l) => setView({ kind: "edit", label: l })}
        onCreate={() => setView({ kind: "edit", label: null })}
        onPatterns={togglePatterns}
      />
    );
  }

  return (
    <div className="lp" ref={root} onKeyDown={trap}>
      <div className="lp-head">
        {back ? <button type="button" className="icon-btn" aria-label="Back" onClick={back}><IconBack size={16} /></button> : <span />}
        <h4>{title}</h4>
        {onClose ? <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><IconClose size={16} /></button> : <span />}
      </div>
      {body}
      {undo && view.kind === "list" && (
        <p className="lp-undo" role="status">
          Label deleted.
          <button type="button" className="btn btn-light btn-sm" disabled={pending} onClick={doUndo}>Undo</button>
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- list
function LabelList({ items, on, q, setQ, more, setMore, withTicks, canEdit, busy, patterns, onToggle, onEdit, onCreate, onPatterns }: {
  items: BoardLabel[]; on: Set<string>; q: string; setQ: (v: string) => void; more: boolean; setMore: (v: boolean) => void;
  withTicks: boolean; canEdit: boolean; busy: boolean; patterns: boolean;
  onToggle: (l: BoardLabel) => void; onEdit: (l: BoardLabel) => void; onCreate: () => void; onPatterns: () => void;
}) {
  const needle = q.trim().toLowerCase();
  const found = useMemo(
    () => (needle ? items.filter((l) => l.name.toLowerCase().includes(needle) || colorName(l.color).toLowerCase().includes(needle)) : items),
    [items, needle],
  );
  const shown = needle || more ? found : found.slice(0, FIRST);
  return (
    <div className="lp-list">
      <input className="pk-search" value={q} data-autofocus placeholder="Search labels…" aria-label="Search labels" onChange={(e) => setQ(e.target.value)} />
      <p className="lp-sub">Labels</p>
      {items.length === 0 && <p className="pk-empty">This board has no labels yet.</p>}
      {items.length > 0 && found.length === 0 && <p className="pk-empty">No label matches.</p>}
      <ul className="lp-rows">
        {shown.map((l) => {
          const checked = on.has(l.id);
          const name = l.name || colorName(l.color);
          return (
            <li key={l.id} className="lp-row">
              {withTicks && (
                <input type="checkbox" className="lp-check" checked={checked} disabled={!canEdit || busy} aria-label={`${name} label on this card`} onChange={() => onToggle(l)} />
              )}
              <button
                type="button"
                className={`lp-bar lbl lc-${l.color} lh-${hueOf(l.color)}${l.name ? "" : " lbl-empty"}`}
                disabled={withTicks ? !canEdit : !canEdit}
                aria-pressed={withTicks ? checked : undefined}
                aria-label={withTicks ? `${name}: ${checked ? "remove from" : "add to"} this card` : `Edit ${name}`}
                title={colorName(l.color)}
                onClick={() => (withTicks ? onToggle(l) : onEdit(l))}
              >
                {l.name}
              </button>
              {canEdit && (
                <button type="button" className="icon-btn lp-pencil" aria-label={`Edit ${name} label`} onClick={() => onEdit(l)}><IconPencil size={15} /></button>
              )}
            </li>
          );
        })}
      </ul>
      {canEdit && <button type="button" className="btn btn-light lp-wide" onClick={onCreate}>Create a new label</button>}
      {!needle && found.length > FIRST && (
        <button type="button" className="btn btn-light lp-wide" onClick={() => setMore(!more)}>{more ? "Show fewer labels" : "Show more labels"}</button>
      )}
      <hr className="lp-rule" />
      <button type="button" className="btn btn-light lp-wide" aria-pressed={patterns} disabled={busy} onClick={onPatterns}>
        {patterns ? "Turn off colourblind friendly mode" : "Turn on colourblind friendly mode"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- edit / create
function LabelEditor({ label, busy, onSave, onDelete }: {
  label: BoardLabel | null; busy: boolean; onSave: (name: string, color: LabelColor) => void; onDelete?: () => void;
}) {
  const [name, setName] = useState(label?.name ?? "");
  const [color, setColor] = useState<LabelColor>(label?.color ?? "green");
  const grid = useRef<HTMLDivElement>(null);
  const empty = !name.trim() && color === "none";

  // Arrow keys move around the 5 x 6 grid.
  const onGridKey = (e: React.KeyboardEvent, i: number) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 5, ArrowUp: -5 }[e.key];
    if (!step) return;
    e.preventDefault();
    const j = i + step;
    if (j >= 0 && j < LABEL_COLORS.length) grid.current?.querySelectorAll<HTMLButtonElement>("button")[j]?.focus();
  };

  return (
    <form className="lp-edit" onSubmit={(e) => { e.preventDefault(); if (!empty) onSave(name, color); }}>
      <div className="lp-preview" aria-hidden="true">
        <LabelChip name={name.trim()} color={color} className="lbl-lg" />
      </div>
      <label className="lp-field">
        <span>Title</span>
        <input className="pk-search" value={name} maxLength={40} data-autofocus onChange={(e) => setName(e.target.value)} />
      </label>
      <p className="lp-sub">Select a colour</p>
      <div className="lp-grid" ref={grid} role="radiogroup" aria-label="Label colour">
        {LABEL_COLORS.map((c, i) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={color === c.id}
            aria-label={c.name}
            title={c.name}
            tabIndex={color === c.id || (color === "none" && i === 0) ? 0 : -1}
            className={`lp-swatch lbl lc-${c.id} lh-${hueOf(c.id)}${color === c.id ? " is-on" : ""}`}
            onClick={() => setColor(c.id)}
            onKeyDown={(e) => onGridKey(e, i)}
          >
            {color === c.id && <IconCheck size={14} />}
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-light lp-wide" disabled={color === "none"} onClick={() => setColor("none")}>
        <IconClose size={14} /> Remove colour
      </button>
      {empty && <p className="field-msg">Give the label a title or a colour.</p>}
      <hr className="lp-rule" />
      <div className="lp-foot">
        <button type="submit" className="btn btn-dark" disabled={busy || empty}>{label ? "Save" : "Create"}</button>
        {onDelete && <button type="button" className="btn btn-danger" disabled={busy} onClick={onDelete}>Delete</button>}
      </div>
    </form>
  );
}
