"use client";

// Phase 4.7B: the Custom Fields manager (board managers). Views:
//  - list: the board's fields (drag the grip, or Alt + arrow keys, to
//    reorder; the chevron opens a field), Suggested fields, New field.
//  - new: name and type (the type cannot change later).
//  - field: rename, dropdown options (add, rename, recolour, reorder,
//    delete), Show field on front of card, Required, Delete field.
//  - delete: says how many cards have a value, then deletes for good.
import { useEffect, useRef, useState, useTransition } from "react";
import {
  addDefaultFields, addOption, addSuggestedField, createField, deleteField, deleteOption, fieldUsage, reorderFields, reorderOptions,
  updateField, updateOption,
} from "@/app/(app)/b/field-actions";
import { IconBack, IconCheck, IconChevron, IconClose, IconGrip, IconPlus, IconTrash } from "@/components/icons";
import { Select } from "@/components/ui/select";
import { FIELD_NAME_MAX, FIELD_TYPES, OPTION_NAME_MAX, SUGGESTED_FIELDS, type CustomField, type FieldOption, type FieldType } from "@/lib/custom-fields";
import { colorName, hueOf, LABEL_COLORS, type LabelColor } from "@/lib/labels";
import { FIELD_ICON } from "./custom-fields";

type Notify = (kind: "ok" | "bad", text: string) => void;
type View = { kind: "list" } | { kind: "new" } | { kind: "field"; id: string } | { kind: "delete"; id: string; uses: number | null };

export function FieldsManager({ boardId, fields, onClose, notify }: {
  boardId: string; fields: CustomField[]; onClose: () => void; notify: Notify;
}) {
  const [pending, start] = useTransition();
  const [view, setView] = useState<View>({ kind: "list" });
  const [items, setItems] = useState(fields);
  useEffect(() => setItems(fields), [fields]);
  const root = useRef<HTMLDivElement>(null);

  // Focus the first field of each view once visible; keep Tab inside.
  useEffect(() => {
    const id = requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus());
    return () => cancelAnimationFrame(id);
  }, [view.kind]);
  const trap = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab" || !root.current) return;
    const f = [...root.current.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), [tabindex='0']")];
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  };

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, okText?: string, after?: () => void) => start(async () => {
    const r = await fn();
    if (!r.ok) return notify("bad", r.error ?? "Something went wrong.");
    if (okText) notify("ok", okText);
    after?.(); // the action refreshed the page already
  });

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const next = [...items];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    setItems(next);
    run(() => reorderFields(boardId, next.map((f) => f.id)));
  };

  const current = view.kind === "field" || view.kind === "delete" ? items.find((f) => f.id === view.id) : undefined;
  let title = "Custom Fields";
  let back: (() => void) | null = null;
  let body: React.ReactNode;

  if (view.kind === "new") {
    title = "New field";
    back = () => setView({ kind: "list" });
    body = <NewField busy={pending} onCreate={(name, type) => start(async () => {
      const r = await createField(boardId, name, type);
      if (!r.ok) return notify("bad", r.error);
      setItems((cur) => [...cur, r.field]);
      notify("ok", `${r.field.name} added to every card.`);
      setView({ kind: "field", id: r.field.id });
    })} />;
  } else if (view.kind === "field" && current) {
    title = "Edit field";
    back = () => setView({ kind: "list" });
    body = <FieldSettings key={current.id} field={current} busy={pending} run={run}
      onLocal={(f) => setItems((cur) => cur.map((x) => (x.id === f.id ? f : x)))}
      onDelete={() => {
        setView({ kind: "delete", id: current.id, uses: null });
        void fieldUsage(current.id).then((n) => setView((v) => (v.kind === "delete" && v.id === current.id ? { ...v, uses: n } : v)));
      }} />;
  } else if (view.kind === "delete" && current) {
    title = "Delete field?";
    back = () => setView({ kind: "field", id: current.id });
    const n = view.uses;
    body = (
      <div className="fm-confirm">
        <p>
          {n === null ? "Counting the cards with a value…"
            : n === 0 ? `No card has a value in ${current.name}.`
            : `${n} card${n === 1 ? " has" : "s have"} a value in ${current.name}.`}
          {" "}Deleting the field removes it from every card on this board, with its values. This cannot be undone.
        </p>
        <button type="button" className="btn btn-danger fm-wide" data-autofocus disabled={pending || n === null}
          onClick={() => run(() => deleteField(current.id), `${current.name} deleted.`, () => {
            setItems((cur) => cur.filter((f) => f.id !== current.id));
            setView({ kind: "list" });
          })}>
          Delete field
        </button>
      </div>
    );
  } else {
    const names = new Set(items.map((f) => f.name.toLowerCase()));
    const suggested = SUGGESTED_FIELDS.filter((s) => !names.has(s.name.toLowerCase()));
    body = (
      <div className="fm-list">
        <p className="fm-help">Select New field to build a field of your own. Fields are added to every card on the board.</p>
        {items.length === 0 && (
          <button type="button" className="btn btn-light fm-wide" disabled={pending} data-autofocus
            onClick={() => run(() => addDefaultFields(boardId), "Default fields added.")}>
            Add the default fields
          </button>
        )}
        {items.length === 0 && (
          <p className="muted-sm">Thumbnail Instructions, Priority, Editor, Video Context, Intro Motion Graphics and Level.</p>
        )}
        <FieldRows items={items} busy={pending} onMove={move} onOpen={(id) => setView({ kind: "field", id })} />
        {suggested.length > 0 && (
          <>
            <p className="fm-sub">Suggested fields</p>
            <ul className="fm-suggest">
              {suggested.map((s) => {
                const Icon = FIELD_ICON[s.type];
                return (
                  <li key={s.key}>
                    <span className="fm-row-name"><Icon size={15} /> {s.name}</span>
                    <button type="button" className="btn btn-light btn-sm" disabled={pending}
                      onClick={() => run(() => addSuggestedField(boardId, s.key), `${s.name} added to every card.`)}>Add</button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <button type="button" className="btn btn-light fm-wide" onClick={() => setView({ kind: "new" })}><IconPlus size={15} /> New field</button>
      </div>
    );
  }

  return (
    <div className="fm" ref={root} onKeyDown={trap}>
      <div className="lp-head">
        {back ? <button type="button" className="icon-btn" aria-label="Back" onClick={back}><IconBack size={16} /></button> : <span />}
        <h4>{title}</h4>
        <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><IconClose size={16} /></button>
      </div>
      {body}
    </div>
  );
}

// ---------------------------------------------------------------- list rows (drag to reorder)
function FieldRows({ items, busy, onMove, onOpen }: { items: CustomField[]; busy: boolean; onMove: (from: number, to: number) => void; onOpen: (id: string) => void }) {
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  if (!items.length) return null;
  return (
    <ul className="fm-rows" aria-label="Fields. Drag a grip, or focus it and press Alt and an arrow key, to reorder.">
      {items.map((f, i) => {
        const Icon = FIELD_ICON[f.type];
        return (
          <li
            key={f.id}
            className={`fm-row${drag === i ? " is-drag" : ""}${over === i && drag !== null && drag !== i ? " is-over" : ""}`}
            draggable={!busy}
            onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", f.id); }}
            onDragOver={(e) => { if (drag !== null) { e.preventDefault(); setOver(i); } }}
            onDragLeave={() => setOver((o) => (o === i ? null : o))}
            onDrop={(e) => { e.preventDefault(); if (drag !== null) onMove(drag, i); setDrag(null); setOver(null); }}
            onDragEnd={() => { setDrag(null); setOver(null); }}
          >
            <button type="button" className="fm-grip" aria-label={`Move ${f.name}. Alt and arrow up or down`} title="Drag to reorder"
              onKeyDown={(e) => {
                if (!e.altKey) return;
                if (e.key === "ArrowUp") { e.preventDefault(); onMove(i, i - 1); }
                if (e.key === "ArrowDown") { e.preventDefault(); onMove(i, i + 1); }
              }}>
              <IconGrip size={16} />
            </button>
            <button type="button" className="fm-open" onClick={() => onOpen(f.id)}>
              <span className="fm-row-name"><Icon size={15} /> {f.name}</span>
              {f.showOnFront && <span className="fm-tag">On card front</span>}
              <IconChevron size={15} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------- new field
function NewField({ busy, onCreate }: { busy: boolean; onCreate: (name: string, type: FieldType) => void }) {
  const [name, setName] = useState("");
  const [type, setType] = useState<FieldType>("text");
  const ok = name.trim().length > 0;
  return (
    <form className="fm-form" onSubmit={(e) => { e.preventDefault(); if (ok) onCreate(name, type); }}>
      <label className="lp-field"><span>Name</span>
        <input className="pk-search" value={name} maxLength={FIELD_NAME_MAX} data-autofocus onChange={(e) => setName(e.target.value)} placeholder="For example Priority" />
      </label>
      <div className="lp-field"><span>Type</span>
        <Select ariaLabel="Field type" size="sm" className="rt-block" value={type} options={FIELD_TYPES.map((t) => ({ value: t.id, label: t.name }))} onChange={(v) => setType(v as FieldType)} />
      </div>
      <p className="muted-sm">The type cannot be changed later. Member fields list the people on this board.</p>
      <button type="submit" className="btn btn-dark fm-wide" disabled={busy || !ok}>Create</button>
    </form>
  );
}

// ---------------------------------------------------------------- one field's settings
function FieldSettings({ field, busy, run, onLocal, onDelete }: {
  field: CustomField; busy: boolean;
  run: (fn: () => Promise<{ ok: boolean; error?: string }>, okText?: string, after?: () => void) => void;
  onLocal: (f: CustomField) => void; onDelete: () => void;
}) {
  const [name, setName] = useState(field.name);
  const typeName = FIELD_TYPES.find((t) => t.id === field.type)?.name ?? field.type;
  const saveName = () => {
    const n = name.trim();
    if (!n || n === field.name) { setName(field.name); return; }
    onLocal({ ...field, name: n });
    run(() => updateField(field.id, { name: n }), "Field renamed.");
  };
  return (
    <div className="fm-form">
      <label className="lp-field"><span>Title</span>
        <input className="pk-search" value={name} maxLength={FIELD_NAME_MAX} data-autofocus onChange={(e) => setName(e.target.value)} onBlur={saveName}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveName(); } }} />
      </label>
      <div className="lp-field"><span>Type</span>
        <div className="fm-type" aria-disabled="true" title="The type cannot be changed">{typeName}<IconChevron size={14} className="fm-down" /></div>
      </div>
      {field.type === "dropdown" && <Options field={field} busy={busy} run={run} onLocal={onLocal} />}
      <label className="fm-check">
        <input type="checkbox" checked={field.showOnFront} disabled={busy}
          onChange={(e) => { onLocal({ ...field, showOnFront: e.target.checked }); run(() => updateField(field.id, { showOnFront: e.target.checked })); }} />
        <span>Show field on front of card</span>
      </label>
      <label className="fm-check">
        <input type="checkbox" checked={field.required} disabled={busy}
          onChange={(e) => { onLocal({ ...field, required: e.target.checked }); run(() => updateField(field.id, { required: e.target.checked })); }} />
        <span>Required (cards show a reminder while it is empty)</span>
      </label>
      <button type="button" className="fm-delete" disabled={busy} onClick={onDelete}>Delete field</button>
    </div>
  );
}

function Options({ field, busy, run, onLocal }: {
  field: CustomField; busy: boolean;
  run: (fn: () => Promise<{ ok: boolean; error?: string }>, okText?: string, after?: () => void) => void;
  onLocal: (f: CustomField) => void;
}) {
  const [adding, setAdding] = useState("");
  const [color, setColor] = useState<LabelColor>("blue");
  const [picker, setPicker] = useState<string | "new" | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const opts = field.options;
  const set = (options: FieldOption[]) => onLocal({ ...field, options });
  const move = (i: number, to: number) => {
    if (to < 0 || to >= opts.length || i === to) return;
    const next = [...opts];
    const [x] = next.splice(i, 1);
    next.splice(to, 0, x);
    set(next);
    run(() => reorderOptions(field.id, next.map((o) => o.id)));
  };
  const add = () => {
    const n = adding.trim();
    if (!n) return;
    run(async () => {
      const r = await addOption(field.id, n, color);
      if (r.ok) { set([...opts, r.option]); setAdding(""); }
      return r;
    });
  };
  return (
    <div className="fm-options">
      <p className="lp-sub">Options</p>
      {opts.length === 0 && <p className="muted-sm">No options yet. Add the choices people can pick.</p>}
      <ul className="fm-opt-rows">
        {opts.map((o, i) => (
          <li key={o.id}
            className={`${drag === i ? "is-drag" : ""}${over === i && drag !== null && drag !== i ? " is-over" : ""}`}
            draggable={!busy}
            onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", o.id); }}
            onDragOver={(e) => { if (drag !== null) { e.preventDefault(); setOver(i); } }}
            onDrop={(e) => { e.preventDefault(); if (drag !== null) move(drag, i); setDrag(null); setOver(null); }}
            onDragEnd={() => { setDrag(null); setOver(null); }}>
            <div className="fm-opt">
              <button type="button" className="fm-grip fm-grip-sm" aria-label={`Move ${o.name}. Alt and arrow up or down`} title="Drag to reorder"
                onKeyDown={(e) => {
                  if (!e.altKey) return;
                  if (e.key === "ArrowUp") { e.preventDefault(); move(i, i - 1); }
                  if (e.key === "ArrowDown") { e.preventDefault(); move(i, i + 1); }
                }}>
                <IconGrip size={15} />
              </button>
              <button type="button" className={`fm-swatch lbl lc-${o.color} lh-${hueOf(o.color)}`} aria-label={`Colour of ${o.name}: ${colorName(o.color)}. Change`}
                aria-expanded={picker === o.id} onClick={() => setPicker(picker === o.id ? null : o.id)} />
              <OptionName option={o} onSave={(n) => { set(opts.map((x) => (x.id === o.id ? { ...x, name: n } : x))); run(() => updateOption(o.id, { name: n })); }} />
              <button type="button" className="icon-btn fm-trash" aria-label={`Delete ${o.name} (clears it on cards)`} title="Delete" disabled={busy}
                onClick={() => run(() => deleteOption(o.id), `${o.name} removed.`, () => set(opts.filter((x) => x.id !== o.id)))}><IconTrash size={16} /></button>
            </div>
            {picker === o.id && (
              <Swatches value={o.color} onPick={(c) => { set(opts.map((x) => (x.id === o.id ? { ...x, color: c } : x))); setPicker(null); run(() => updateOption(o.id, { color: c })); }} />
            )}
          </li>
        ))}
      </ul>
      <div className="fm-opt fm-opt-new">
        <button type="button" className={`fm-swatch lbl lc-${color} lh-${hueOf(color)}`} aria-label={`Colour of the new item: ${colorName(color)}. Change`}
          aria-expanded={picker === "new"} onClick={() => setPicker(picker === "new" ? null : "new")} />
        <input className="pk-search" value={adding} maxLength={OPTION_NAME_MAX} placeholder="Add item…" aria-label="New item"
          onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
        <button type="button" className="btn btn-light btn-sm" disabled={busy || !adding.trim()} onClick={add}>Add</button>
      </div>
      {picker === "new" && <Swatches value={color} onPick={(c) => { setColor(c); setPicker(null); }} />}
    </div>
  );
}

function OptionName({ option, onSave }: { option: FieldOption; onSave: (name: string) => void }) {
  const [v, setV] = useState(option.name);
  useEffect(() => setV(option.name), [option.name]);
  const commit = () => { const n = v.trim(); if (!n) setV(option.name); else if (n !== option.name) onSave(n); };
  return (
    <input className="pk-search fm-opt-name" value={v} maxLength={OPTION_NAME_MAX} aria-label={`Option name: ${option.name}`}
      onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }} />
  );
}

function Swatches({ value, onPick }: { value: LabelColor; onPick: (c: LabelColor) => void }) {
  return (
    <div className="lp-grid fm-grid" role="radiogroup" aria-label="Option colour">
      {LABEL_COLORS.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={value === c.id} aria-label={c.name} title={c.name}
          className={`lp-swatch lbl lc-${c.id} lh-${hueOf(c.id)}${value === c.id ? " is-on" : ""}`} onClick={() => onPick(c.id)}>
          {value === c.id && <IconCheck size={13} />}
        </button>
      ))}
      <button type="button" role="radio" aria-checked={value === "none"} className={`lp-swatch lbl lc-none fm-none${value === "none" ? " is-on" : ""}`} onClick={() => onPick("none")}>
        No colour
      </button>
    </div>
  );
}
