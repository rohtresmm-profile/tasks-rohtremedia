"use client";

// OpenAI model picker (2026-12-24): a dropdown that opens a popup with a
// search box, the default on top, and the key's models grouped by family
// (GPT-6.3, GPT-6, o4…), newest family first. Arrow keys and Enter work.
import { useEffect, useMemo, useRef, useState } from "react";
import { IconCheck, IconChevron, IconSearch } from "@/components/icons";
import { Popover } from "@/components/ui/core/popover";

const familyOf = (id: string) => {
  const g = id.match(/^gpt-(\d+(?:\.\d+)?)/i);
  if (g) return `GPT-${g[1]}`;
  const o = id.match(/^(o\d+)/i);
  if (o) return o[1];
  return "Other";
};
const famRank = (f: string) => {
  const n = f.match(/(\d+(?:\.\d+)?)/);
  return (f.startsWith("GPT") ? 1000 : f === "Other" ? 0 : 500) + (n ? Number.parseFloat(n[1]) : 0);
};

export function ModelPicker({ value, models, fallback, onChange }: { value: string; models: string[]; fallback: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const all = [...new Set([...(value && !models.includes(value) ? [value] : []), ...models])].filter((m) => !needle || m.toLowerCase().includes(needle));
    const map = new Map<string, string[]>();
    for (const m of all) { const f = familyOf(m); map.set(f, [...(map.get(f) ?? []), m]); }
    return [...map.entries()].sort((a, b) => famRank(b[0]) - famRank(a[0]));
  }, [models, q, value]);
  const flat = useMemo(() => ["", ...groups.flatMap(([, ms]) => ms)].filter((m) => m !== "" || !q.trim()), [groups, q]);

  const show = (next: boolean) => { setOpen(next); if (next) { setQ(""); setActive(0); } };
  // the picked row stays in view while the arrow keys move
  useEffect(() => { list.current?.querySelector("[data-active]")?.scrollIntoView({ block: "nearest" }); }, [active]);
  const pick = (m: string) => { onChange(m); show(false); };
  const label = value || `Default (${fallback})`;

  const row = (m: string, name: string, note?: string) => (
    <button key={m || "default"} type="button" role="option" tabIndex={-1} aria-selected={value === m} className="ui-row" data-plain=""
      data-active={flat[active] === m || undefined} data-selected={value === m || undefined} onClick={() => pick(m)}>
      <span className="ui-row-text"><span>{name}</span>{note && <small>{note}</small>}</span>
      <span className="ui-row-tick" data-on={value === m || undefined}><IconCheck size={16} /></span>
    </button>
  );

  return (
    <Popover title="Choose a model" width={360} align="end" open={open} onOpenChange={show}
      trigger={
        <button type="button" className="ui-select" data-open={open || undefined} aria-label={`Model: ${label}`}>
          <span className="ui-select-label">{label}</span>
          <IconChevron size={16} className="ui-select-caret" />
        </button>
      }>
      <div className="ad-models">
        <label className="ui-search">
          <IconSearch size={16} />
          <input className="ui-input" data-autofocus="" value={q} placeholder={`Search ${models.length} models`} aria-label="Search models" autoComplete="off"
            onChange={(e) => { setQ(e.target.value); setActive(0); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(flat.length - 1, i + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
              else if (e.key === "Enter" && flat[active] !== undefined) { e.preventDefault(); pick(flat[active]); }
            }} />
        </label>
        <div className="ad-models-list" ref={list} role="listbox" aria-label="Models">
          {!q.trim() && row("", `Default (${fallback})`, "Or the server setting OPENAI_MODEL")}
          {groups.map(([fam, ms]) => (
            <div key={fam} role="group" aria-label={fam}>
              <p className="ui-row-label">{fam}</p>
              {ms.map((m) => row(m, m))}
            </div>
          ))}
          {groups.length === 0 && <p className="ad-none">No model matches &ldquo;{q}&rdquo;.</p>}
        </div>
      </div>
    </Popover>
  );
}
