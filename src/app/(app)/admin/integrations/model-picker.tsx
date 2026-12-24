"use client";

// OpenAI model picker (2026-12-24): a dropdown that opens a popup with a
// search box, the default on top, and the key's models grouped by family
// (GPT-6.3, GPT-6, o4…), newest family first. Arrow keys and Enter work.
import { useMemo, useRef, useState } from "react";
import { Popover } from "@/components/ui/popover";
import { IconCheck, IconSearch } from "@/components/icons";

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
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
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

  const pick = (m: string) => { onChange(m); setAnchor(null); setQ(""); };
  const label = value || `Default (${fallback})`;

  return (
    <>
      <button type="button" className={`rt-select rt-select-md${anchor ? " is-open" : ""}`} aria-haspopup="dialog" aria-expanded={Boolean(anchor)}
        aria-label="OpenAI model" onClick={(e) => { setActive(Math.max(0, flat.indexOf(value))); setAnchor(anchor ? null : e.currentTarget); }}>
        <span className="rt-select-label">{label}</span>
        <svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true" className="rt-select-caret">
          <path d="m5.5 8 4.5 4.5L14.5 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {anchor && (
        <Popover anchor={anchor} title="Choose a model" width={360} onClose={() => { setAnchor(null); setQ(""); }} className="mp-pop">
          <div className="mp">
            <label className="mp-search">
              <IconSearch size={15} />
              <input autoFocus value={q} placeholder={`Search ${models.length} models`} aria-label="Search models"
                onChange={(e) => { setQ(e.target.value); setActive(0); }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(flat.length - 1, i + 1)); }
                  else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
                  else if (e.key === "Enter" && flat[active] !== undefined) { e.preventDefault(); pick(flat[active]); }
                }} />
            </label>
            <div className="mp-list" ref={list} role="listbox" aria-label="Models">
              {!q.trim() && (
                <button type="button" role="option" aria-selected={value === ""} className={`mp-row mp-default${value === "" ? " is-on" : ""}${flat[active] === "" ? " is-active" : ""}`} onClick={() => pick("")}>
                  <span><b>Default ({fallback})</b><small>Or the server setting OPENAI_MODEL</small></span>
                  {value === "" && <IconCheck size={15} />}
                </button>
              )}
              {groups.map(([fam, ms]) => (
                <div key={fam} className="mp-group">
                  <p className="mp-fam">{fam}</p>
                  {ms.map((m) => (
                    <button key={m} type="button" role="option" aria-selected={value === m} className={`mp-row${value === m ? " is-on" : ""}${flat[active] === m ? " is-active" : ""}`} onClick={() => pick(m)}>
                      <span>{m}</span>
                      {value === m && <IconCheck size={15} />}
                    </button>
                  ))}
                </div>
              ))}
              {groups.length === 0 && <p className="mp-empty">No model matches &ldquo;{q}&rdquo;.</p>}
            </div>
          </div>
        </Popover>
      )}
    </>
  );
}
