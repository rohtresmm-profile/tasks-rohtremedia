"use client";

// Template gallery (2026-12-16), Trello-style: category list on the left, a
// search box, featured categories, featured templates and one row per
// category. Clicking a template opens a preview with its lists; admins can
// name the new board and start it from the template.
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createBoardFromPanel } from "@/app/(app)/b/nav-actions";
import { LogoMark } from "@/components/brand";
import { IconArrowRight, IconBoards, IconBulb, IconCalendar, IconCheckBox, IconClose, IconGridView, IconInbox, IconLink, IconPalette, IconPeople, IconPlay, IconSearch, IconSettings, IconShare, IconSpark, IconStar, IconTag, IconUser } from "@/components/icons";
import type { Template, TemplateCategory } from "@/lib/templates";

// a line icon for every category in the sidebar (same style as the API docs sidebar)
const CAT_ICON: Record<string, React.ReactNode> = {
  video: <IconPlay size={16} />, business: <IconBoards size={16} />, design: <IconPalette size={16} />, education: <IconBulb size={16} />,
  engineering: <IconSettings size={16} />, marketing: <IconShare size={16} />, hr: <IconPeople size={16} />, personal: <IconUser size={16} />,
  productivity: <IconCheckBox size={16} />, product: <IconSpark size={16} />, project: <IconCalendar size={16} />, remote: <IconLink size={16} />,
  sales: <IconTag size={16} />, support: <IconInbox size={16} />, team: <IconStar size={16} />,
};

type Cat = TemplateCategory & { thumb: string };
type Tpl = Template & { thumb: string };

/** Board code from a name: initials (or first letters), 2 to 6 characters, starting with a letter. */
function codeFrom(name: string): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  let code = words.map((w) => w[0]).join("").slice(0, 4);
  if (code.length < 2) code = (words[0] ?? "BOARD").slice(0, 4);
  if (!/^[A-Z]/.test(code)) code = `B${code}`;
  return code.slice(0, 6);
}

export function TemplateGallery({ categories, templates, canCreate, initialCategory }: {
  categories: Cat[]; templates: Tpl[]; canCreate: boolean; initialCategory: string;
}) {
  const [cat, setCat] = useState(initialCategory);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Tpl | null>(null);

  const query = q.trim().toLowerCase();
  const matches = useMemo(
    () => (query ? templates.filter((t) => `${t.name} ${t.blurb} ${t.lists.map((l) => l[0]).join(" ")}`.toLowerCase().includes(query)) : []),
    [query, templates],
  );
  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? "";

  function pick(id: string) {
    setCat(id);
    setQ("");
    window.history.replaceState(null, "", id ? `/templates?c=${id}` : "/templates");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="tg">
      <aside className="tg-side" aria-label="Template categories">
        <button type="button" className={`tg-side-item${!cat ? " is-on" : ""}`} aria-current={!cat ? "page" : undefined} onClick={() => pick("")}>
          <span className="tg-side-ico" aria-hidden="true"><IconGridView size={16} /></span>All templates
        </button>
        <p className="tg-side-label">Categories</p>
        {categories.map((c) => (
          <button key={c.id} type="button" className={`tg-side-item${cat === c.id ? " is-on" : ""}`} aria-current={cat === c.id ? "page" : undefined} onClick={() => pick(c.id)}>
            <span className="tg-side-ico" aria-hidden="true">{CAT_ICON[c.id] ?? <IconBoards size={16} />}</span>{c.name}
          </button>
        ))}
      </aside>

      <main className="tg-main">
        <header className="tg-head">
          <div>
            <h1>{cat ? catName(cat) : "Templates"}</h1>
            <p>{cat ? categories.find((c) => c.id === cat)?.blurb : `${templates.length} ready-made boards. Pick one, name it, start working.`}</p>
          </div>
          <label className="tg-search">
            <IconSearch size={16} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a template" aria-label="Find a template" />
          </label>
        </header>

        {query ? (
          <section className="tg-sec">
            <h2 className="tg-sec-title">{matches.length} result{matches.length === 1 ? "" : "s"} for “{q.trim()}”</h2>
            {matches.length ? <Grid items={matches} onOpen={setOpen} catName={catName} /> : <p className="tg-empty">No template matches. Try another word.</p>}
          </section>
        ) : cat ? (
          <section className="tg-sec">
            <Grid items={templates.filter((t) => t.category === cat)} onOpen={setOpen} catName={catName} />
          </section>
        ) : (
          <>
            <section className="tg-sec">
              <h2 className="tg-sec-title">Featured categories</h2>
              <div className="tg-cats">
                {categories.map((c) => (
                  <button key={c.id} type="button" className="tg-cat" onClick={() => pick(c.id)}>
                    <span className="tg-cat-img" style={{ background: c.thumb }} />
                    <span className="tg-cat-name">{c.name}</span>
                  </button>
                ))}
              </div>
            </section>
            <section className="tg-sec">
              <h2 className="tg-sec-title">New and notable</h2>
              <Grid items={templates.filter((t) => t.featured).slice(0, 6)} onOpen={setOpen} catName={catName} />
            </section>
            {categories.map((c) => (
              <section key={c.id} className="tg-sec">
                <div className="tg-sec-row">
                  <h2 className="tg-sec-title">{c.name}</h2>
                  <button type="button" className="btn btn-light btn-sm" onClick={() => pick(c.id)}>More for {c.name} <IconArrowRight size={14} /></button>
                </div>
                <Grid items={templates.filter((t) => t.category === c.id).slice(0, 3)} onOpen={setOpen} catName={catName} />
              </section>
            ))}
          </>
        )}
      </main>

      {open && <Preview tpl={open} catName={catName(open.category)} canCreate={canCreate} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Grid({ items, onOpen, catName }: { items: Tpl[]; onOpen: (t: Tpl) => void; catName: (id: string) => string }) {
  return (
    <div className="tg-grid">
      {items.map((t) => (
        <button key={t.id} type="button" className="tg-card" onClick={() => onOpen(t)}>
          <span className="tg-card-img" style={{ background: t.thumb }}>
            <span className="tg-card-mark"><LogoMark size={26} /></span>
          </span>
          <span className="tg-card-body">
            <b>{t.name}</b>
            <small>by RohTre Media · {catName(t.category)}</small>
            <span className="tg-card-text">{t.blurb}</span>
            <span className="tg-card-meta">{t.lists.length} lists</span>
          </span>
        </button>
      ))}
    </div>
  );
}

function Preview({ tpl, catName, canCreate, onClose }: { tpl: Tpl; catName: string; canCreate: boolean; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(tpl.name);
  const [code, setCode] = useState(codeFrom(tpl.name));
  const [codeTouched, setCodeTouched] = useState(false);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    box.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function use(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    start(async () => {
      const r = await createBoardFromPanel({ name, code, client: "", background: null, template: `tpl:${tpl.id}` });
      if (!r.ok) { setErr(r.error); return; }
      router.push(`/b/${r.code}`);
    });
  }

  return (
    <div className="tg-modal-wrap" role="dialog" aria-modal="true" aria-label={tpl.name}>
      <button type="button" className="tg-scrim" aria-label="Close" onClick={onClose} />
      <div className="tg-modal" ref={box} tabIndex={-1}>
        <div className="tg-modal-cover" style={{ background: tpl.thumb }}>
          <button type="button" className="icon-btn tg-close" onClick={onClose} aria-label="Close"><IconClose size={18} /></button>
        </div>
        <div className="tg-modal-body">
          <p className="tg-modal-cat">{catName}</p>
          <h2>{tpl.name}</h2>
          <p className="tg-modal-text">{tpl.blurb}</p>
          <p className="tg-modal-label">Lists on this board</p>
          <ol className="tg-lists">
            {tpl.lists.map(([l, kind]) => (
              <li key={l} className={kind ? `is-${kind}` : ""}>{l}</li>
            ))}
          </ol>
          {canCreate ? (
            <form className="tg-use" onSubmit={use}>
              <label className="field">
                <span>Board name</span>
                <input value={name} maxLength={80} required onChange={(e) => { setName(e.target.value); if (!codeTouched) setCode(codeFrom(e.target.value)); }} />
              </label>
              <label className="field tg-code">
                <span>Code</span>
                <input value={code} maxLength={6} required className="code-input" onChange={(e) => { setCodeTouched(true); setCode(e.target.value.toUpperCase()); }} />
              </label>
              <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? "Creating…" : "Use template"}</button>
              {err && <p className="field-error tg-err" role="alert">{err}</p>}
            </form>
          ) : (
            <p className="tg-note">Ask an admin to create a board from this template.</p>
          )}
        </div>
      </div>
    </div>
  );
}
