"use client";

// API docs, one section at a time (owner, 2026-12-17). The left menu works
// like tabs: Webhooks shows only Webhooks, n8n only n8n, a REST resource
// shows only its endpoints. The address keeps the section (#webhooks), so
// links, Back and Forward work. Every "#…" link on the page switches too
// (tiles, "Browse endpoints", the operation lists). An operation link opens
// its resource and scrolls to that operation.
import { useEffect, useRef, useState } from "react";
import {
  IconAlert, IconBell, IconBolt, IconBoards, IconCheckBox, IconComment, IconGridView, IconKey, IconListView, IconPaperclip,
  IconScript, IconSearch, IconShield, IconSpark, IconTag, IconUpload,
} from "@/components/icons";

// Menu icons (2026-12-17): every item has its icon in a small square, like
// the main Rohtrello sidebar.
const GUIDE_ICON: Record<string, React.ReactNode> = {
  start: <IconGridView size={16} />, quick: <IconBolt size={16} />, auth: <IconKey size={16} />, errors: <IconAlert size={16} />,
  webhooks: <IconBell size={16} />, n8n: <IconBolt size={16} />, python: <IconScript size={16} />, agents: <IconSpark size={16} />,
  "upload-post": <IconUpload size={16} />,
};
const RES_ICON: Record<string, React.ReactNode> = {
  Basics: <IconShield size={16} />, Search: <IconSearch size={16} />, Boards: <IconBoards size={16} />, Lists: <IconListView size={16} />,
  Cards: <IconCheckBox size={16} />, Comments: <IconComment size={16} />, Checklists: <IconCheckBox size={16} />,
  "Labels and members": <IconTag size={16} />, Files: <IconPaperclip size={16} />, Webhooks: <IconBell size={16} />,
};

export type NavOp = { id: string; method: string; label: string };
export type NavResource = { id: string; label: string; ops: NavOp[] };
type Item = { id: string; label: string };

const FIRST = "start";

/** The section to show for an address hash, and the item inside it to scroll to. */
function resolve(hash: string): { page: string; target: string | null } {
  const id = decodeURIComponent(hash.replace(/^#/, ""));
  if (!id) return { page: FIRST, target: null };
  const el = document.getElementById(id);
  const page = el?.closest<HTMLElement>(".docs-page");
  if (!el || !page) return { page: FIRST, target: null };
  return { page: page.id, target: page.id === id ? null : id };
}

function useDocsHash() {
  // n changes on every visit, so clicking the section you are already on still scrolls back to its top
  const [state, setState] = useState<{ page: string; target: string | null; n: number }>({ page: FIRST, target: null, n: 0 });
  useEffect(() => {
    const sync = () => setState((s) => ({ ...resolve(window.location.hash), n: s.n + 1 }));
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("docs:go", sync);
    return () => { window.removeEventListener("hashchange", sync); window.removeEventListener("docs:go", sync); };
  }, []);
  return state;
}

export function DocsNav({ guides, resources }: { guides: Item[]; resources: NavResource[] }) {
  const { page, target, n } = useDocsHash();
  const active = target ?? page;
  const navRef = useRef<HTMLElement>(null);

  // Every "#…" link on the page: switch sections ourselves instead of letting
  // the browser jump (its jump left the top of the section under the header).
  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href^="#"]');
      if (!a || !a.closest(".docs")) return;
      e.preventDefault();
      a.blur();
      const hash = a.getAttribute("href") ?? "#";
      if (hash !== window.location.hash) history.pushState(null, "", hash);
      window.dispatchEvent(new Event("docs:go"));
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  // show only the chosen section; scroll to the very top, or to the chosen operation
  useEffect(() => {
    document.querySelectorAll<HTMLElement>(".docs-page").forEach((el) => el.classList.toggle("is-shown", el.id === page));
    const id = requestAnimationFrame(() => {
      if (target) document.getElementById(target)?.scrollIntoView({ block: "start" });
      else window.scrollTo({ top: 0 });
    });
    return () => cancelAnimationFrame(id);
  }, [page, target, n]);

  // keep the current link in view
  useEffect(() => {
    const link = navRef.current?.querySelector<HTMLElement>(`[data-nav="${CSS.escape(active)}"]`);
    const nav = navRef.current;
    if (link && nav) {
      const l = link.getBoundingClientRect(), n = nav.getBoundingClientRect();
      if (l.top < n.top + 8 || l.bottom > n.bottom - 8) nav.scrollTo({ top: nav.scrollTop + (l.top - n.top) - n.height / 3, behavior: "smooth" });
    }
  }, [active]);

  return (
    <nav ref={navRef} className="docs-nav" aria-label="Contents">
      <p className="docs-nav-title">Guides</p>
      {guides.map((g) => (
        <a key={g.id} href={`#${g.id}`} data-nav={g.id} aria-current={page === g.id ? "page" : undefined}
          className={`docs-nav-link${page === g.id ? " is-active" : ""}`}><span className="dn-ico">{GUIDE_ICON[g.id]}</span>{g.label}</a>
      ))}
      <p className="docs-nav-title">REST API</p>
      {resources.map((r) => (
        <a key={r.id} href={`#${r.id}`} data-nav={r.id} aria-current={page === r.id ? "page" : undefined}
          className={`docs-nav-link${page === r.id ? " is-active" : ""}`}><span className="dn-ico">{RES_ICON[r.label]}</span>{r.label}</a>
      ))}
    </nav>
  );
}

/** Previous / next section at the bottom of each section. */
export function DocsPager({ order }: { order: Item[] }) {
  const { page } = useDocsHash();
  const i = Math.max(0, order.findIndex((x) => x.id === page));
  const prev = order[i - 1];
  const next = order[i + 1];
  if (!prev && !next) return null;
  return (
    <nav className="docs-pager" aria-label="More sections">
      {prev ? <a href={`#${prev.id}`} className="docs-pager-link" aria-label={`Previous: ${prev.label}`}><b>← {prev.label}</b></a> : <span />}
      {next ? <a href={`#${next.id}`} className="docs-pager-link is-next" aria-label={`Next: ${next.label}`}><b>{next.label} →</b></a> : <span />}
    </nav>
  );
}
