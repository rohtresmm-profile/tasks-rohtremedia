"use client";

// A field that narrows down what is on the page: a magnifier in front and,
// once something is typed, a small × that empties it.
import { useRef } from "react";
import { IconClose, IconSearch } from "@/components/icons";
import { IconButton } from "./icon-button";

export function SearchField({ label, value, onChange, placeholder }: {
  /** Its name for screen readers, e.g. "Find a template". */
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  const box = useRef<HTMLInputElement>(null);
  return (
    <div className="ui-search">
      <IconSearch size={16} />
      <input ref={box} className="ui-input" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} autoComplete="off" />
      {value && <IconButton label="Clear" tooltip={false} icon={<IconClose size={16} />} onClick={() => { onChange(""); box.current?.focus(); }} />}
    </div>
  );
}
