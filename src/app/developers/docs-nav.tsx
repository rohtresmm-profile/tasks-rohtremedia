"use client";

// Left menu of the API docs, like Trello's REST reference: guides, then each
// resource folds open to its operations. The item on screen is highlighted,
// its resource opens by itself and the menu scrolls to keep it in view.
import { useEffect, useRef, useState } from "react";

export type NavOp = { id: string; method: string; label: string };
export type NavResource = { id: string; label: string; ops: NavOp[] };

export function DocsNav({ guides, resources }: { guides: { id: string; label: string }[]; resources: NavResource[] }) {
  const [active, setActive] = useState(guides[0]?.id ?? "");
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const navRef = useRef<HTMLElement>(null);

  // which section is on screen: the last heading that passed the top band
  useEffect(() => {
    const ids = [...guides.map((g) => g.id), ...resources.flatMap((r) => [r.id, ...r.ops.map((o) => o.id)])];
    const els = ids.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    let frame = 0;
    const pick = () => {
      frame = 0;
      let current = els[0]?.id ?? "";
      for (const el of els) {
        if (el.getBoundingClientRect().top - 96 <= 0) current = el.id; else break;
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = els[els.length - 1]?.id ?? current;
      setActive(current);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(pick); };
    pick();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); if (frame) cancelAnimationFrame(frame); };
  }, [guides, resources]);

  // open the resource that holds the active item; keep the active link visible in the menu
  useEffect(() => {
    const owner = resources.find((r) => r.id === active || r.ops.some((o) => o.id === active));
    if (owner) setOpen((s) => (s.has(owner.id) ? s : new Set(s).add(owner.id)));
    const link = navRef.current?.querySelector<HTMLElement>(`[data-nav="${CSS.escape(active)}"]`);
    const nav = navRef.current;
    if (link && nav) {
      const l = link.getBoundingClientRect(), n = nav.getBoundingClientRect();
      if (l.top < n.top + 8 || l.bottom > n.bottom - 8) nav.scrollTo({ top: nav.scrollTop + (l.top - n.top) - n.height / 3, behavior: "smooth" });
    }
  }, [active, resources]);

  const go = (id: string) => (e: React.MouseEvent) => {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    history.replaceState(null, "", `#${id}`);
    setActive(id);
  };
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <nav ref={navRef} className="docs-nav" aria-label="Contents">
      <p className="docs-nav-title">Guides</p>
      {guides.map((g) => (
        <a key={g.id} href={`#${g.id}`} data-nav={g.id} onClick={go(g.id)} className={`docs-nav-link${active === g.id ? " is-active" : ""}`}>{g.label}</a>
      ))}
      <p className="docs-nav-title">REST API</p>
      {resources.map((r) => {
        const isOpen = open.has(r.id);
        const inside = active === r.id || r.ops.some((o) => o.id === active);
        return (
          <div key={r.id} className={`docs-nav-res${isOpen ? " is-open" : ""}`}>
            <div className={`docs-nav-res-row${inside ? " is-inside" : ""}`}>
              <a href={`#${r.id}`} data-nav={r.id} onClick={(e) => { go(r.id)(e); setOpen((s) => new Set(s).add(r.id)); }}>{r.label}</a>
              <button type="button" aria-label={isOpen ? `Close ${r.label}` : `Open ${r.label}`} aria-expanded={isOpen} onClick={() => toggle(r.id)}>
                <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 8 4 4 4-4" /></svg>
              </button>
            </div>
            {isOpen && (
              <div className="docs-nav-ops">
                {r.ops.map((o) => (
                  <a key={o.id} href={`#${o.id}`} data-nav={o.id} onClick={go(o.id)} className={active === o.id ? "is-active" : undefined}>
                    <span className={`docs-nav-m docs-nav-m-${o.method}`}>{o.method === "delete" ? "DEL" : o.method.toUpperCase()}</span>
                    <span className="docs-nav-op">{o.label}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
