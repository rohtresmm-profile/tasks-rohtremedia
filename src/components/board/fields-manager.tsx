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
import { Button } from "@/components/ui/core/button";
import { IconButton } from "@/components/ui/core/icon-button";
import { Select } from "@/components/ui/core/select";
import { Switch } from "@/components/ui/core/switch";
import { FIELD_NAME_MAX, FIELD_TYPES, OPTION_NAME_MAX, SUGGESTED_FIELDS, type CustomField, type FieldOption, type FieldType } from "@/lib/custom-fields";
import { colorName, hueOf, LABEL_COLORS, type LabelColor } from "@/lib/labels";
import { useDragSort } from "@/lib/use-drag-sort";
import { type Notify } from "./card-parts";
import { FIELD_ICON } from "./custom-fields";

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
      <div className="bd-form">
        <p className="ui-help">
          {n === null ? "Counting the cards with a value…"
            : n === 0 ? `No card has a value in ${current.name}.`
            : `${n} card${n === 1 ? " has" : "s have"} a value in ${current.name}.`}
          {" "}Deleting the field removes it from every card on this board, with its values. This cannot be undone.
        </p>
        <Button kind="danger" size="md" full data-autofocus="" loading={pending} disabled={n === null}
          onClick={() => run(() => deleteField(current.id), `${current.name} deleted.`, () => {
            setItems((cur) => cur.filter((f) => f.id !== current.id));
            setView({ kind: "list" });
          })}>
          Delete field
        </Button>
      </div>
    );
  } else {
    const names = new Set(items.map((f) => f.name.toLowerCase()));
    const suggested = SUGGESTED_FIELDS.filter((s) => !names.has(s.name.toLowerCase()));
    body = (
      <div className="bd-form">
        <p className="ui-help">Select New field to build a field of your own. Fields are added to every card on the board.</p>
        {items.length === 0 && (
          <div className="ui-field">
            <Button size="md" full data-autofocus="" loading={pending} onClick={() => run(() => addDefaultFields(boardId), "Default fields added.")}>Add the default fields</Button>
            <small>Thumbnail Instructions, Priority, Editor, Video Context, Intro Motion Graphics and Level.</small>
          </div>
        )}
        <FieldRows items={items} busy={pending} onMove={move} onOpen={(id) => setView({ kind: "field", id })} />
        {suggested.length > 0 && (
          <div>
            <p className="ui-row-label cd-fm-label">Suggested fields</p>
            <ul className="cd-fm-rows">
              {suggested.map((s) => {
                const Icon = FIELD_ICON[s.type];
                return (
                  <li key={s.key}>
                    <span className="cd-fm-name"><Icon size={16} /> {s.name}</span>
                    <Button size="sm" disabled={pending} onClick={() => run(() => addSuggestedField(boardId, s.key), `${s.name} added to every card.`)}>Add</Button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <Button size="md" full icon={<IconPlus size={16} />} onClick={() => setView({ kind: "new" })}>New field</Button>
      </div>
    );
  }

  return (
    <div className="bd-lp" ref={root} onKeyDown={trap}>
      <div className="bd-lp-head">
        {back && <IconButton label="Back" tooltip={false} icon={<IconBack size={16} />} onClick={back} />}
        <h2 className="ui-pop-title">{title}</h2>
        <IconButton label="Close" tooltip={false} icon={<IconClose size={16} />} onClick={onClose} />
      </div>
      {body}
    </div>
  );
}

// ---------------------------------------------------------------- list rows (drag to reorder)
function FieldRows({ items, busy, onMove, onOpen }: { items: CustomField[]; busy: boolean; onMove: (from: number, to: number) => void; onOpen: (id: string) => void }) {
  const sort = useDragSort(items.map((f) => f.id), (_id, from, to) => onMove(from, to));
  if (!items.length) return null;
  const byId = new Map(items.map((f) => [f.id, f]));
  return (
    <ul className="cd-fm-rows" aria-label="Fields. Drag a grip, or focus it and press Alt and an arrow key, to reorder." {...sort.listProps}>
      {sort.order.map((id) => {
        const f = byId.get(id);
        if (!f) return null;
        const i = items.indexOf(f);
        const Icon = FIELD_ICON[f.type];
        return (
          <li key={f.id} data-dragging={sort.dragId === f.id || undefined} draggable={!busy} {...sort.itemProps(f.id)}>
            <Grip name={f.name} onMove={(d) => onMove(i, i + d)} />
            <button type="button" className="cd-fm-open" onClick={() => onOpen(f.id)}>
              <span className="cd-fm-name"><Icon size={16} /> {f.name}</span>
              {f.showOnFront && <small>On card front</small>}
              <IconChevron size={16} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Grip({ name, onMove }: { name: string; onMove: (by: -1 | 1) => void }) {
  return (
    <button type="button" className="cd-grip" aria-label={`Move ${name}. Alt and arrow up or down`} title="Drag to reorder"
      onKeyDown={(e) => {
        if (!e.altKey) return;
        if (e.key === "ArrowUp") { e.preventDefault(); onMove(-1); }
        if (e.key === "ArrowDown") { e.preventDefault(); onMove(1); }
      }}>
      <IconGrip size={16} />
    </button>
  );
}

// ---------------------------------------------------------------- new field
function NewField({ busy, onCreate }: { busy: boolean; onCreate: (name: string, type: FieldType) => void }) {
  const [name, setName] = useState("");
  const [type, setType] = useState<FieldType>("text");
  const ok = name.trim().length > 0;
  return (
    <form className="bd-form" onSubmit={(e) => { e.preventDefault(); if (ok) onCreate(name, type); }}>
      <label className="ui-field"><span>Name</span>
        <input className="ui-input" value={name} maxLength={FIELD_NAME_MAX} data-autofocus onChange={(e) => setName(e.target.value)} placeholder="For example Priority" />
      </label>
      <div className="ui-field"><span>Type</span>
        <Select ariaLabel="Field type" value={type} options={FIELD_TYPES.map((t) => ({ value: t.id, label: t.name }))} onChange={(v) => setType(v as FieldType)} />
        <small>The type cannot be changed later. Member fields list the people on this board.</small>
      </div>
      <Button type="submit" kind="primary" size="md" full loading={busy} disabled={!ok}>Create</Button>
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
    <div className="bd-form">
      <label className="ui-field"><span>Title</span>
        <input className="ui-input" value={name} maxLength={FIELD_NAME_MAX} data-autofocus onChange={(e) => setName(e.target.value)} onBlur={saveName}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveName(); } }} />
      </label>
      <label className="ui-field"><span>Type</span>
        <input className="ui-input" value={typeName} disabled title="The type cannot be changed" />
      </label>
      {field.type === "dropdown" && <Options field={field} busy={busy} run={run} onLocal={onLocal} />}
      <Switch label="Show field on front of card" checked={field.showOnFront} disabled={busy}
        onChange={(on) => { onLocal({ ...field, showOnFront: on }); run(() => updateField(field.id, { showOnFront: on })); }} />
      <Switch label="Required (cards show a reminder while it is empty)" checked={field.required} disabled={busy}
        onChange={(on) => { onLocal({ ...field, required: on }); run(() => updateField(field.id, { required: on })); }} />
      <Button size="md" full risky disabled={busy} onClick={onDelete}>Delete field</Button>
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
  const sort = useDragSort(opts.map((o) => o.id), (_id, from, to) => move(from, to));
  const optById = new Map(opts.map((o) => [o.id, o]));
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
    <div className="ui-field">
      <span>Options</span>
      {opts.length === 0 && <small>No options yet. Add the choices people can pick.</small>}
      <ul className="cd-fm-rows" {...sort.listProps}>
        {sort.order.map((id) => optById.get(id)).filter((o): o is FieldOption => !!o).map((o) => { const i = opts.indexOf(o); return (
          <li key={o.id} data-dragging={sort.dragId === o.id || undefined} draggable={!busy} {...sort.itemProps(o.id)}>
            <Grip name={o.name} onMove={(d) => move(i, i + d)} />
            <button type="button" className={`cd-fm-colour bd-swatch lbl lc-${o.color} lh-${hueOf(o.color)}`} aria-label={`Colour of ${o.name}: ${colorName(o.color)}. Change`}
              aria-expanded={picker === o.id} onClick={() => setPicker(picker === o.id ? null : o.id)} />
            <OptionName option={o} onSave={(n) => { set(opts.map((x) => (x.id === o.id ? { ...x, name: n } : x))); run(() => updateOption(o.id, { name: n })); }} />
            <IconButton label="Delete" tooltip={false} aria-description={`${o.name}; clears it on cards`} title="Delete (clears it on cards)" icon={<IconTrash size={16} />} disabled={busy}
              onClick={() => run(() => deleteOption(o.id), `${o.name} removed.`, () => set(opts.filter((x) => x.id !== o.id)))} />
            {picker === o.id && (
              <Swatches value={o.color} onPick={(c) => { set(opts.map((x) => (x.id === o.id ? { ...x, color: c } : x))); setPicker(null); run(() => updateOption(o.id, { color: c })); }} />
            )}
          </li>
        ); })}
      </ul>
      <div className="cd-fm-new">
        <button type="button" className={`cd-fm-colour bd-swatch lbl lc-${color} lh-${hueOf(color)}`} aria-label={`Colour of the new item: ${colorName(color)}. Change`}
          aria-expanded={picker === "new"} onClick={() => setPicker(picker === "new" ? null : "new")} />
        <input className="ui-input" value={adding} maxLength={OPTION_NAME_MAX} placeholder="Add item…" aria-label="New item"
          onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
        <Button size="md" disabled={busy || !adding.trim()} onClick={add}>Add</Button>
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
    <input className="ui-input" value={v} maxLength={OPTION_NAME_MAX} aria-label={`Option name: ${option.name}`}
      onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }} />
  );
}

function Swatches({ value, onPick }: { value: LabelColor; onPick: (c: LabelColor) => void }) {
  return (
    <div className="bd-swatches" role="radiogroup" aria-label="Option colour">
      {LABEL_COLORS.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={value === c.id} aria-label={c.name} title={c.name}
          className={`bd-swatch lbl lc-${c.id} lh-${hueOf(c.id)}`} onClick={() => onPick(c.id)}>
          {value === c.id && <IconCheck size={16} />}
        </button>
      ))}
      <Button size="sm" full role="radio" aria-checked={value === "none"} onClick={() => onPick("none")}>No colour</Button>
    </div>
  );
}
