"use client";

// Template gallery (2026-12-16), Trello-style: category list on the left, a
// search box, featured categories, featured templates and one row per
// category. Clicking a template opens a preview with its lists; admins can
// name the new board and start it from the template.
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { createBoardFromPanel } from "@/app/(app)/b/nav-actions";
import { LogoMark } from "@/components/brand";
import { IconArrowRight, IconBoards, IconBulb, IconCalendar, IconCheckBox, IconGridView, IconInbox, IconLink, IconPalette, IconPeople, IconPlay, IconSettings, IconShare, IconSpark, IconStar, IconTag, IconUser } from "@/components/icons";
import { SideBack } from "@/components/shell/side-back";
import { Button } from "@/components/ui/core/button";
import { Dialog } from "@/components/ui/core/dialog";
import { SearchField } from "@/components/ui/core/search-field";
import type { Template, TemplateCategory } from "@/lib/templates";

// a line icon for every category in the sidebar (same style as the API docs sidebar)
const CAT_ICON: Record<string, React.ReactNode> = {
  video: <IconPlay size={18} />, business: <IconBoards size={18} />, design: <IconPalette size={18} />, education: <IconBulb size={18} />,
  engineering: <IconSettings size={18} />, marketing: <IconShare size={18} />, hr: <IconPeople size={18} />, personal: <IconUser size={18} />,
  productivity: <IconCheckBox size={18} />, product: <IconSpark size={18} />, project: <IconCalendar size={18} />, remote: <IconLink size={18} />,
  sales: <IconTag size={18} />, support: <IconInbox size={18} />, team: <IconStar size={18} />,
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
  // the picked template stays while its window fades out; `n` gives every opening a fresh form
  const [view, setView] = useState<{ tpl: Tpl; n: number; open: boolean } | null>(null);
  const setOpen = (tpl: Tpl) => setView((v) => ({ tpl, n: (v?.n ?? 0) + 1, open: true }));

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
    document.querySelector(".page")?.scrollTo({ top: 0 });
  }

  const row = (id: string, name: string, icon: React.ReactNode) => (
    <button key={id || "all"} type="button" className="pg-nav-item" aria-current={cat === id ? "page" : undefined} onClick={() => pick(id)}>{icon}{name}</button>
  );

  return (
    <div className="pg-split">
      <aside className="pg-side" aria-label="Template categories">
        <SideBack href="/boards" section="Templates" to="boards" />
        <nav className="pg-nav" aria-label="Categories">
          {row("", "All templates", <IconGridView size={18} />)}
          <p className="pg-nav-label">Categories</p>
          {categories.map((c) => row(c.id, c.name, CAT_ICON[c.id] ?? <IconBoards size={18} />))}
        </nav>
      </aside>

      <div className="pg-main">
        <div className="pg-col">
          <header className="pg-head">
            <div>
              <h1>{cat ? catName(cat) : "Templates"}</h1>
              <p>{cat ? categories.find((c) => c.id === cat)?.blurb : `${templates.length} ready-made boards. Pick one, name it, start working.`}</p>
            </div>
            <SearchField label="Find a template" placeholder="Find a template" value={q} onChange={setQ} />
          </header>

          <div key={query ? "found" : cat} className="pg-swap">
            {query ? (
              <section className="pg-sec">
                <div className="pg-sec-head"><h2>{matches.length} result{matches.length === 1 ? "" : "s"} for “{q.trim()}”</h2></div>
                {matches.length ? <Grid items={matches} onOpen={setOpen} catName={catName} /> : <p className="pg-none">No template matches. Try another word.</p>}
              </section>
            ) : cat ? (
              <section className="pg-sec">
                <Grid items={templates.filter((t) => t.category === cat)} onOpen={setOpen} catName={catName} />
              </section>
            ) : (
              <>
                <section className="pg-sec">
                  <div className="pg-sec-head"><h2>Featured categories</h2></div>
                  <div className="pg-cats">
                    {categories.map((c) => (
                      <button key={c.id} type="button" className="pg-cat" onClick={() => pick(c.id)}>
                        <span className="pg-cat-img" style={{ background: c.thumb }} />
                        <span>{c.name}</span>
                      </button>
                    ))}
                  </div>
                </section>
                <section className="pg-sec">
                  <div className="pg-sec-head"><h2>New and notable</h2></div>
                  <Grid items={templates.filter((t) => t.featured).slice(0, 6)} onOpen={setOpen} catName={catName} />
                </section>
                {categories.map((c) => (
                  <section key={c.id} className="pg-sec">
                    <div className="pg-sec-head">
                      <h2>{c.name}</h2>
                      <Button size="sm" iconEnd={<IconArrowRight size={16} />} onClick={() => pick(c.id)}>More for {c.name}</Button>
                    </div>
                    <Grid items={templates.filter((t) => t.category === c.id).slice(0, 3)} onOpen={setOpen} catName={catName} />
                  </section>
                ))}
              </>
            )}
          </div>
        </div>
      </div>

      {view && (
        <Preview key={view.n} open={view.open} tpl={view.tpl} catName={catName(view.tpl.category)} canCreate={canCreate}
          onClose={() => setView((v) => (v ? { ...v, open: false } : v))} />
      )}
    </div>
  );
}

function Grid({ items, onOpen, catName }: { items: Tpl[]; onOpen: (t: Tpl) => void; catName: (id: string) => string }) {
  return (
    <div className="pg-grid" data-wide="">
      {items.map((t) => (
        <button key={t.id} type="button" className="pg-tpl" onClick={() => onOpen(t)}>
          <span className="pg-cover" style={{ background: t.thumb }}>
            <span className="pg-tpl-mark"><LogoMark size={22} /></span>
          </span>
          <span className="pg-tpl-body">
            <b>{t.name}</b>
            <small>by RohTre Media · {catName(t.category)}</small>
            <span className="pg-tpl-text">{t.blurb}</span>
            <small>{t.lists.length} lists</small>
          </span>
        </button>
      ))}
    </div>
  );
}

function Preview({ open, tpl, catName, canCreate, onClose }: { open: boolean; tpl: Tpl; catName: string; canCreate: boolean; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(tpl.name);
  const [code, setCode] = useState(codeFrom(tpl.name));
  const [codeTouched, setCodeTouched] = useState(false);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const form = useId();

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
    <Dialog open={open} onClose={onClose} title={tpl.name} description={catName}
      footer={canCreate && <Button kind="primary" type="submit" form={form} loading={pending}>Use template</Button>}>
      <div className="pg-tpl-view">
        <span className="pg-cover" style={{ background: tpl.thumb }} aria-hidden="true" />
        <p>{tpl.blurb}</p>
        <div className="ui-field">
          <span>Lists on this board</span>
          <ol className="pg-lists">
            {tpl.lists.map(([l, kind]) => <li key={l} data-kind={kind}>{l}</li>)}
          </ol>
        </div>
        {canCreate ? (
          <form id={form} className="pg-use" onSubmit={use}>
            <label className="ui-field">
              <span>Board name</span>
              <input className="ui-input" value={name} maxLength={80} required onChange={(e) => { setName(e.target.value); if (!codeTouched) setCode(codeFrom(e.target.value)); }} />
            </label>
            <label className="ui-field">
              <span>Code</span>
              <input className="ui-input upper" value={code} maxLength={6} required onChange={(e) => { setCodeTouched(true); setCode(e.target.value.toUpperCase()); }} />
            </label>
            {err && <p className="ui-error" role="alert">{err}</p>}
          </form>
        ) : (
          <p className="ui-help">Ask an admin to create a board from this template.</p>
        )}
      </div>
    </Dialog>
  );
}
