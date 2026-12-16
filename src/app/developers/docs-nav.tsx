"use client";

// Left menu of the API docs: highlights the section on screen (like the app's sidebar).
import { useEffect, useState } from "react";

export type NavGroup = { title: string; items: { id: string; label: string; count?: number }[] };

export function DocsNav({ groups }: { groups: NavGroup[] }) {
  const [active, setActive] = useState(groups[0]?.items[0]?.id ?? "");
  useEffect(() => {
    const ids = groups.flatMap((g) => g.items.map((i) => i.id));
    const els = ids.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(e.target.id, e.isIntersecting);
      const first = ids.find((id) => seen.get(id));
      if (first) setActive(first);
    }, { rootMargin: "-80px 0px -60% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [groups]);
  return (
    <nav className="docs-nav" aria-label="Contents">
      {groups.map((g) => (
        <div key={g.title} className="docs-nav-group">
          <p>{g.title}</p>
          {g.items.map((i) => (
            <a key={i.id} href={`#${i.id}`} className={active === i.id ? "is-active" : undefined}>
              <span>{i.label}</span>
              {i.count !== undefined && <span className="docs-nav-count">{i.count}</span>}
            </a>
          ))}
        </div>
      ))}
    </nav>
  );
}
