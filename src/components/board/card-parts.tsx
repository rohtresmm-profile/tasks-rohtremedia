"use client";

// The building blocks of the card window (PRODUCTION_UI.md P3). Every section
// is a <Section>, everything listed in one (links, files, voice-over parts,
// render links, reference videos) is a <CardRow>, so they all line up and
// look the same.
import { IconLink as IconChain, IconMore, IconSpark } from "@/components/icons";
import { Button } from "@/components/ui/core/button";
import { POP_OUT } from "@/components/ui/core/floating";
import { IconButton } from "@/components/ui/core/icon-button";
import { Menu, MenuItem } from "@/components/ui/core/menu";
import { usePopup } from "@/components/ui/core/steps";
import { providerOf } from "@/lib/link-kind";

export type Notify = (kind: "ok" | "bad", text: string, undo?: () => void) => void;

/** Do something on the page after a popup has closed and given the focus back. */
export const afterPopup = (fn: () => void) => window.setTimeout(fn, POP_OUT + 60);

/** Gives content inside a popup its close() and back(). */
export function WithPopup({ children }: { children: (popup: ReturnType<typeof usePopup>) => React.ReactNode }) {
  return <>{children(usePopup())}</>;
}

// ---------------------------------------------------------------- section
export function Section({ icon, title, titleId, note, end, children, ...rest }: Omit<React.HTMLAttributes<HTMLElement>, "className" | "title"> & {
  icon: React.ReactNode;
  title: string;
  titleId?: string;
  /** Grey line next to the title: formats, counts. */
  note?: React.ReactNode;
  /** Buttons at the right end of the heading. */
  end?: React.ReactNode;
}) {
  return (
    <section {...rest} className="cd-sec">
      <header className="cd-sec-head">
        <span className="cd-sec-icon" aria-hidden="true">{icon}</span>
        <h3 id={titleId}>{title}</h3>
        {note && <span className="cd-sec-note">{note}</span>}
        {end && <div className="cd-sec-end">{end}</div>}
      </header>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------- row
/** One thing in a section: square tile, name with a grey line, buttons. What comes after (player, question) spans the row. */
export function CardRow({ tile, name, href, onOpen, meta, acts, children }: {
  tile: React.ReactNode;
  name: string;
  /** The name opens this in a new tab. */
  href?: string;
  /** Or: the name opens something here. */
  onOpen?: () => void;
  meta?: React.ReactNode;
  acts?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <li className="cd-row">
      {tile}
      <div className="cd-row-text">
        {href ? <a className="cd-row-name" href={href} target="_blank" rel="noopener noreferrer" title={name}>{name}</a>
          : onOpen ? <button type="button" className="cd-row-name" title={name} onClick={onOpen}>{name}</button>
          : <b className="cd-row-name" title={name}>{name}</b>}
        {meta && <small>{meta}</small>}
      </div>
      {acts && <div className="cd-row-acts">{acts}</div>}
      {children}
    </li>
  );
}

/** The ⋯ menu at the end of a row. */
export function RowMenu({ label, items }: { label: string; items: { label: string; danger?: boolean; onSelect: () => void }[] }) {
  return (
    <Menu label={label} width={200} align="end" trigger={<IconButton outlined tooltip={false} label={label} icon={<IconMore size={16} />} />}>
      {items.map((it) => <MenuItem key={it.label} danger={it.danger} onSelect={it.onSelect}>{it.label}</MenuItem>)}
    </Menu>
  );
}

/** "Remove this?" inside the thing it is about: Cancel, then the red button. */
export function Ask({ children, yes, busy, onYes, onNo }: { children: React.ReactNode; yes: string; busy: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <div className="cd-ask" role="alert">
      <span>{children}</span>
      <Button size="sm" onClick={onNo}>Cancel</Button>
      <Button size="sm" kind="danger" disabled={busy} onClick={onYes}>{yes}</Button>
    </div>
  );
}

// ---------------------------------------------------------------- fields
/** A field for a link: the site's logo in front, an optional button after it. */
export function LinkInput({ logo, bad = false, end, ...input }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "className"> & {
  logo: React.ReactNode; bad?: boolean; end?: React.ReactNode;
}) {
  return (
    <div className="cd-link-input">
      <span className="cd-link-logo" aria-hidden="true">{logo}</span>
      <input inputMode="url" spellCheck={false} autoComplete="off" {...input} className="ui-input" aria-invalid={bad || undefined} />
      {end}
    </div>
  );
}

/** The one special button in Rohtrello (owner, 2026-12-17): a red pill with a twinkling spark, for things AI makes. */
export function AiButton({ children, busy = false, size = "sm", ...rest }: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "className"> & {
  busy?: boolean; size?: "sm" | "lg"; ref?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <button type="button" {...rest} className="cd-ai" data-size={size} data-no-loader="" aria-busy={busy || undefined}>
      <IconSpark size={size === "lg" ? 16 : 14} /> {children}
    </button>
  );
}

// ---------------------------------------------------------------- logos
export function ProviderLogo({ url, size = 22 }: { url: string; size?: number }) {
  const p = providerOf(url);
  if (p === "youtube") {
    return (
      <svg className="plogo" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="YouTube">
        <rect x="1.5" y="5" width="21" height="14" rx="4.2" fill="#FF0000" />
        <path d="M10 9.1v5.8l5-2.9-5-2.9Z" fill="#fff" />
      </svg>
    );
  }
  if (p === "frameio") {
    return (
      <svg className="plogo" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="Frame.io">
        <g fill="#6A5CFF">
          <rect x="4" y="4.5" width="3" height="15" rx="1.5" />
          <rect x="9.5" y="7" width="3" height="10" rx="1.5" />
          <rect x="15" y="9.25" width="3" height="5.5" rx="1.5" />
        </g>
      </svg>
    );
  }
  return <span className="cd-logo-link" aria-hidden="true"><IconChain size={Math.round(size * 0.8)} /></span>;
}
