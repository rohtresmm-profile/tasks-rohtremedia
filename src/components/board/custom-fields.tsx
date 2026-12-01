"use client";

// Phase 4.7B: the "Custom Fields" section of a card. One input per field of
// the board, in a 3-column grid (1 on phones). Each field saves on its own
// (text and numbers when you leave the box or press Enter, the rest at once)
// and shows "Saving…" then "Saved". Edit opens the field manager (managers).
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { setFieldValue } from "@/app/(app)/b/field-actions";
import { IconCalendar, IconCheckBox, IconDropdown, IconFields, IconHash, IconPeople, IconText } from "@/components/icons";
import { DateCalendar } from "@/components/ui/date-calendar";
import { Popover } from "@/components/ui/popover";
import { Select } from "@/components/ui/select";
import { TEXT_VALUE_MAX, type CustomField, type FieldType, type FieldValue, type ValueInput } from "@/lib/custom-fields";
import { fmtDateTime } from "@/lib/format";
import { FieldsManager } from "./fields-manager";

type Notify = (kind: "ok" | "bad", text: string) => void;
type Person = { id: string; name: string };

export const FIELD_ICON: Record<FieldType, (p: { size?: number }) => React.ReactNode> = {
  text: IconText, dropdown: IconDropdown, member: IconPeople, date: IconCalendar, checkbox: IconCheckBox, number: IconHash,
};

export function CustomFieldsSection({ cardId, boardId, fields, values, people, editable, canManage, notify }: {
  cardId: string; boardId: string; fields: CustomField[]; values: FieldValue[]; people: Person[];
  editable: boolean; canManage: boolean; notify: Notify;
}) {
  const [manager, setManager] = useState<HTMLElement | null>(null);
  if (!fields.length && !canManage) return null;
  const byField = new Map(values.map((v) => [v.fieldId, v]));
  const missing = fields.filter((f) => f.required && !byField.has(f.id)).length;

  return (
    <section className="bay cf-bay" aria-labelledby="cf-title">
      <header className="bay-head">
        <span className="bay-icon"><IconFields size={18} /></span>
        <h3 id="cf-title">Custom Fields</h3>
        {missing > 0 && <span className="bay-note cf-missing">{missing} required field{missing === 1 ? "" : "s"} empty</span>}
        {canManage && (
          <button type="button" className="btn btn-light btn-sm cf-edit" aria-haspopup="dialog" onClick={(e) => setManager(manager ? null : e.currentTarget)}>
            Edit
          </button>
        )}
      </header>
      {fields.length === 0 ? (
        <p className="muted-sm">No custom fields on this board yet. Use Edit to add fields like Priority or Editor; they show on every card.</p>
      ) : (
        <div className="cf-grid">
          {fields.map((f) => (
            <FieldCell key={f.id} cardId={cardId} field={f} value={byField.get(f.id)} people={people} editable={editable} notify={notify} />
          ))}
        </div>
      )}
      {manager && (
        <Popover anchor={manager} onClose={() => setManager(null)} width={340} align="end">
          <FieldsManager boardId={boardId} fields={fields} onClose={() => setManager(null)} notify={notify} />
        </Popover>
      )}
    </section>
  );
}

type Status = "idle" | "saving" | "saved";

function FieldCell({ cardId, field, value, people, editable, notify }: {
  cardId: string; field: CustomField; value: FieldValue | undefined; people: Person[]; editable: boolean; notify: Notify;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("idle");
  const [err, setErr] = useState("");
  const Icon = FIELD_ICON[field.type];
  const id = `cf-${field.id}`;

  useEffect(() => {
    if (status !== "saved") return;
    const t = setTimeout(() => setStatus("idle"), 1800);
    return () => clearTimeout(t);
  }, [status]);

  const save = async (input: ValueInput | null) => {
    setErr("");
    setStatus("saving");
    const r = await setFieldValue(cardId, field.id, input);
    if (!r.ok) { setStatus("idle"); setErr(r.error); notify("bad", r.error); return false; }
    setStatus("saved");
    router.refresh();
    return true;
  };

  const empty = !value;
  return (
    <div className={`cf-cell${field.required && empty ? " is-required-empty" : ""}`}>
      <label className="cf-name" htmlFor={id}>
        <Icon size={14} />
        <span>{field.name}</span>
        {field.required && <span className="cf-req" aria-label="required">*</span>}
        <span className={`cf-status is-${status}`} aria-live="polite">{status === "saving" ? "Saving…" : status === "saved" ? "Saved" : ""}</span>
      </label>
      <FieldControl id={id} field={field} value={value} people={people} editable={editable} save={save} />
      {err && <p className="field-msg">{err}</p>}
    </div>
  );
}

function FieldControl({ id, field, value, people, editable, save }: {
  id: string; field: CustomField; value: FieldValue | undefined; people: Person[]; editable: boolean;
  save: (input: ValueInput | null) => Promise<boolean>;
}) {
  switch (field.type) {
    case "text": return <TextControl id={id} field={field} initial={value?.text ?? ""} editable={editable} save={save} />;
    case "number": return <NumberControl id={id} field={field} initial={value?.number ?? null} editable={editable} save={save} />;
    case "date": return <DateControl id={id} field={field} initial={value?.date ?? null} editable={editable} save={save} />;
    case "checkbox":
      return (
        <label className="cf-check">
          <input id={id} type="checkbox" checked={Boolean(value?.bool)} disabled={!editable}
            onChange={(e) => void save(e.target.checked ? { type: "checkbox", bool: true } : null)} />
          <span>{value?.bool ? "Yes" : "No"}</span>
        </label>
      );
    case "dropdown": {
      const chosen = field.options.find((o) => o.id === value?.optionId);
      if (!editable) return <p className={`cf-readonly${chosen ? ` cf-pill lbl lc-${chosen.color}` : ""}`}>{chosen?.name ?? "None"}</p>;
      return (
        <Select
          ariaLabel={field.name}
          size="sm"
          className={`cf-sel${chosen ? ` has-color lc-${chosen.color}` : ""}`}
          value={value?.optionId ?? ""}
          placeholder="Select…"
          options={[{ value: "", label: "None" }, ...field.options.map((o) => ({ value: o.id, label: o.name }))]}
          onChange={(v) => void save(v ? { type: "dropdown", optionId: v } : null)}
        />
      );
    }
    case "member": {
      const who = people.find((p) => p.id === value?.memberId);
      if (!editable) return <p className="cf-readonly">{who?.name ?? (value?.memberId ? "Someone who left the board" : "None")}</p>;
      return (
        <Select
          ariaLabel={field.name}
          size="sm"
          className={`cf-sel${who ? " has-member" : ""}`}
          value={value?.memberId ?? ""}
          placeholder="Select…"
          options={[{ value: "", label: "None" }, ...people.map((p) => ({ value: p.id, label: p.name }))]}
          onChange={(v) => void save(v ? { type: "member", memberId: v } : null)}
        />
      );
    }
  }
}

function TextControl({ id, field, initial, editable, save }: {
  id: string; field: CustomField; initial: string; editable: boolean; save: (input: ValueInput | null) => Promise<boolean>;
}) {
  const [v, setV] = useState(initial);
  const last = useRef(initial);
  useEffect(() => { setV(initial); last.current = initial; }, [initial]);
  const commit = async () => {
    const next = v.trim();
    if (next === last.current.trim()) return;
    if (await save(next ? { type: "text", text: next } : null)) last.current = next;
  };
  if (!editable) return <p className="cf-readonly" title={initial}>{initial || "None"}</p>;
  return (
    <input
      id={id}
      className="cf-input"
      value={v}
      maxLength={TEXT_VALUE_MAX}
      placeholder={`Add ${field.name}…`}
      aria-required={field.required || undefined}
      title={v || undefined}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLInputElement).blur(); }
        if (e.key === "Escape") { setV(last.current); }
      }}
    />
  );
}

function NumberControl({ id, field, initial, editable, save }: {
  id: string; field: CustomField; initial: number | null; editable: boolean; save: (input: ValueInput | null) => Promise<boolean>;
}) {
  const start = initial === null ? "" : String(initial);
  const [v, setV] = useState(start);
  const [bad, setBad] = useState(false);
  useEffect(() => setV(start), [start]);
  const commit = async () => {
    const t = v.trim().replace(/,/g, "");
    if (t === start) { setBad(false); return; }
    if (!t) { setBad(false); await save(null); return; }
    const n = Number(t);
    if (!Number.isFinite(n)) { setBad(true); return; }
    setBad(false);
    await save({ type: "number", number: n });
  };
  if (!editable) return <p className="cf-readonly">{start || "None"}</p>;
  return (
    <>
      <input
        id={id}
        className={`cf-input${bad ? " is-bad" : ""}`}
        value={v}
        inputMode="decimal"
        placeholder={`Add ${field.name}…`}
        aria-invalid={bad || undefined}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }}
      />
      {bad && <p className="field-msg">Type a number, for example 12 or 3.5.</p>}
    </>
  );
}

function DateControl({ id, field, initial, editable, save }: {
  id: string; field: CustomField; initial: string | null; editable: boolean; save: (input: ValueInput | null) => Promise<boolean>;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [busy, setBusy] = useState(false);
  if (!editable) return <p className="cf-readonly">{initial ? fmtDateTime(initial) : "None"}</p>;
  return (
    <>
      <button id={id} type="button" className={`cf-input cf-date${initial ? "" : " is-empty"}`} aria-haspopup="dialog" onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}>
        {initial ? fmtDateTime(initial) : `Add ${field.name}…`}
      </button>
      {anchor && (
        <Popover anchor={anchor} title={field.name} onClose={() => setAnchor(null)}>
          <DateCalendar
            value={initial}
            busy={busy}
            label={field.name}
            defaultTime="12:00"
            onSave={async (iso) => { setBusy(true); const ok = await save({ type: "date", date: iso }); setBusy(false); if (ok) setAnchor(null); }}
            onRemove={async () => { setBusy(true); const ok = await save(null); setBusy(false); if (ok) setAnchor(null); }}
          />
        </Popover>
      )}
    </>
  );
}
