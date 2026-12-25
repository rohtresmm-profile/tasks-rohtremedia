"use client";

// Rohtrello dropdown: our own look instead of the browser's grey <select>.
// - Works inside normal forms: give it a `name` and it submits like a select
//   (a hidden input carries the value).
// - Or use `value` + `onChange` for instant actions.
// - Keyboard: Enter/Space/↓ opens, ↑/↓ moves, Enter picks, Esc closes,
//   typing a letter jumps to the next option starting with it.
// - The list opens in <body> with fixed position, so tables and scrolling
//   panels never cut it off.
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type Option = { value: string; label: string; hint?: string; disabled?: boolean };

type Props = {
  options: Option[];
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  ariaLabel: string;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
};

export function Select({ options, name, value, defaultValue = "", onChange, placeholder = "Choose…", ariaLabel, disabled, size = "md", className = "" }: Props) {
  const [inner, setInner] = useState(defaultValue);
  const current = value ?? inner;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; up: boolean; max: number } | null>(null);
  const [edges, setEdges] = useState({ top: false, bottom: false }); // more options above / below (soft fade)
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const selected = options.find((o) => o.value === current);

  const measured = useRef<number | null>(null); // the menu's real height once it has rendered
  const measuredW = useRef<number | null>(null); // and its real width (hints can make it wider)
  function place() {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    // Fit the menu to the room on screen: open downwards unless there is clearly more room above.
    // First a guess from the options; after the menu renders, its real height (hints can wrap).
    const rows = measured.current ?? options.reduce((h, o) => h + (o.hint ? 54 : 40), 0) + 14;
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    // below if the whole menu fits there, else above if it fits there, else the side with more room
    const up = rows <= below ? false : rows <= above ? true : above > below;
    const max = Math.min(420, rows, up ? above : below);
    // wider for options with a hint, so hints stay on one line where possible
    const width = Math.min(Math.max(r.width, options.some((o) => o.hint) ? 300 : 200), window.innerWidth - 16);
    // keep the whole menu on screen: use its real width once known
    const real = Math.min(Math.max(width, measuredW.current ?? 0), window.innerWidth - 16);
    const left = Math.min(Math.max(8, r.left), window.innerWidth - real - 8);
    setPos({ left, top: up ? r.top - 6 : r.bottom + 6, width, up, max });
  }

  useLayoutEffect(() => {
    measured.current = null;
    measuredW.current = null;
    if (open) place();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // once the menu is on screen, measure its full height and place it again if the guess was off
  useLayoutEffect(() => {
    const ul = list.current;
    if (!open || !ul || measured.current !== null) return;
    measured.current = ul.scrollHeight + 2;
    measuredW.current = ul.offsetWidth;
    place();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pos]);

  // keep the highlighted option in view (on open and with the arrow keys)
  useLayoutEffect(() => {
    const ul = list.current;
    if (!open || !ul) return;
    const li = ul.children[active] as HTMLElement | undefined;
    if (li) {
      if (li.offsetTop < ul.scrollTop + 6) ul.scrollTop = li.offsetTop - 6;
      else if (li.offsetTop + li.offsetHeight > ul.scrollTop + ul.clientHeight - 6) ul.scrollTop = li.offsetTop + li.offsetHeight - ul.clientHeight + 6;
    }
    setEdges({ top: ul.scrollTop > 2, bottom: ul.scrollTop + ul.clientHeight < ul.scrollHeight - 2 });
  }, [open, active, pos]);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      const t = e.target as Node;
      if (btn.current?.contains(t) || list.current?.contains(t)) return;
      setOpen(false);
    };
    const reposition = () => place();
    document.addEventListener("mousedown", close);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function pick(o: Option) {
    if (o.disabled) return;
    if (value === undefined) setInner(o.value);
    onChange?.(o.value);
    setOpen(false);
    btn.current?.focus();
  }

  function step(from: number, dir: 1 | -1) {
    for (let i = 1; i <= options.length; i++) {
      const n = (from + dir * i + options.length) % options.length;
      if (!options[n].disabled) return n;
    }
    return from;
  }

  function onKey(e: React.KeyboardEvent) {
    if (disabled) return;
    if (!open && ["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      const i = options.findIndex((o) => o.value === current);
      setActive(i >= 0 ? i : step(-1, 1));
      setOpen(true);
      return;
    }
    if (!open) return;
    if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => step(a, 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => step(a, -1)); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (options[active]) pick(options[active]); }
    else if (e.key === "Tab") setOpen(false);
    else if (e.key.length === 1) {
      const k = e.key.toLowerCase();
      const n = options.findIndex((o, i) => i > active && !o.disabled && o.label.toLowerCase().startsWith(k));
      const m = n >= 0 ? n : options.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(k));
      if (m >= 0) setActive(m);
    }
  }

  return (
    <>
      {name && <input type="hidden" name={name} value={current} />}
      <button
        ref={btn}
        type="button"
        className={`rt-select rt-select-${size}${open ? " is-open" : ""}${selected ? "" : " is-empty"} ${className}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          const i = options.findIndex((o) => o.value === current);
          setActive(i >= 0 ? i : 0);
          setOpen((v) => !v);
        }}
        onKeyDown={onKey}
      >
        <span className="rt-select-label">{selected?.label ?? placeholder}</span>
        <svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true" className="rt-select-caret">
          <path d="m5.5 8 4.5 4.5L14.5 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && pos && createPortal(
        <ul
          ref={list}
          id={id}
          role="listbox"
          aria-label={ariaLabel}
          className={`rt-options${pos.up ? " is-up" : ""}${edges.top ? " more-up" : ""}${edges.bottom ? " more-down" : ""}`}
          style={{ left: pos.left, top: pos.top, minWidth: pos.width, maxWidth: "calc(100vw - 16px)", maxHeight: pos.max }}
          onScroll={(e) => {
            const ul = e.currentTarget;
            setEdges({ top: ul.scrollTop > 2, bottom: ul.scrollTop + ul.clientHeight < ul.scrollHeight - 2 });
          }}
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={o.value === current}
              aria-disabled={o.disabled || undefined}
              className={`${i === active ? "is-active" : ""}${o.value === current ? " is-selected" : ""}${o.disabled ? " is-disabled" : ""}`}
              onMouseEnter={() => !o.disabled && setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(o)}
            >
              <span className="rt-option-text">
                <span>{o.label}</span>
                {o.hint && <small>{o.hint}</small>}
              </span>
              {o.value === current && (
                <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><path d="m4.5 10.5 3.5 3.5 7.5-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              )}
            </li>
          ))}
        </ul>,
        document.body,
      )}
    </>
  );
}

// ROLE_OPTIONS lives in src/lib/roles.ts so server pages can use it.
