import Link from "next/link";
import { Suspense } from "react";
import { Avatar, LogoMark } from "@/components/brand";
import { boardBgThumb, boardBgIsLight } from "@/lib/board-bg";
import { IconBoards, IconCalendar, IconGridView, IconLogout, IconPeople, IconSearch, IconUser, IconArchive } from "@/components/icons";
import { AppSwitcher } from "@/components/app-switcher";
import { PageTransition } from "@/components/page-transition";
import { SearchShortcut } from "@/components/search-shortcut";
import { BoardSwitcher } from "@/components/shell/board-switcher";
import { CreateBoard } from "@/components/shell/create-board";
import { SideLink } from "@/components/side-link";
import { MenuCloser } from "@/components/menu-closer";
import { NavProgress } from "@/components/nav-progress";
import { SidebarToggle } from "@/components/sidebar-toggle";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { signOut } from "../actions";
import { SubmitButton } from "@/components/ui/submit-button";
import { WorkspaceSwitcher } from "@/components/shell/workspace-switcher";
import { currentWorkspace } from "@/lib/workspace";

// App frame for every signed-in page: ink top bar, left sidebar with the
// boards you can open, and the page on the right (Trello-style layout, our look).
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  const supabase = await supabaseServer();
  const [{ data: allBoards }, ws] = await Promise.all([
    supabase.from("boards").select("id, name, code, background, is_template, workspace_id").is("archived_at", null).order("name"),
    currentWorkspace(me.id),
  ]);
  // the sidebar lists the boards of the workspace you are in (2026-12-17)
  const boards = (allBoards ?? []).filter((b) => !ws.current || b.workspace_id === ws.current.id);
  const display = me.name || me.email;

  return (
    <div className="app">
      <header className="topbar">
        <SidebarToggle />
        <AppSwitcher />
        <Link href="/boards" className="topbar-brand tb-brand" aria-label="Rohtrello home">
          {/* the R mark keeps moving on its own (play nudge, yellow card slide, light sweep); no hover effect */}
          <span className="tb-logo"><LogoMark size={32} animated /></span>
          <span className="tb-word">Roh<span>trello</span></span>
        </Link>
        <form className="topbar-search" action="/search" role="search">
          <IconSearch size={16} />
          <input name="q" placeholder="Search cards" aria-label="Search cards" maxLength={100} />
          <kbd>/</kbd>
        </form>
        <CreateBoard templates={(allBoards ?? []).filter((b) => b.is_template).map((b) => ({ id: b.id, name: b.name }))} />
        <div className="topbar-right">
          <details className="menu">
            <summary aria-label="Account menu">
              <Avatar name={display} size={30} />
            </summary>
            <div className="menu-pop">
              <div className="menu-head">
                <Avatar name={display} size={36} />
                <div>
                  <strong>{me.name || "No name yet"}</strong>
                  <span>{me.email}</span>
                </div>
              </div>
              <Link href="/settings" className="menu-item"><IconUser size={16} /> Settings</Link>
              <form action={signOut}>
                <SubmitButton className="menu-item"><IconLogout size={16} /> Sign out</SubmitButton>
              </form>
            </div>
          </details>
        </div>
        <Suspense fallback={null}><NavProgress /></Suspense>
      </header>

      <aside className="sidebar">
        <WorkspaceSwitcher current={ws.current} all={ws.all} isAdmin={me.isOwner} />
        <nav className="side-nav" aria-label="Main">
          <SideLink href="/search" className="only-phone"><IconSearch size={18} /> Search</SideLink>
          <SideLink href="/boards" exact><IconBoards size={18} /> Boards</SideLink>
          <SideLink href="/planner"><IconCalendar size={18} /> Planner</SideLink>
          <SideLink href="/templates"><IconGridView size={18} /> Templates</SideLink>
          <SideLink href="/archived"><IconArchive size={18} /> Archived</SideLink>
          {me.isOwner && <SideLink href="/admin"><IconPeople size={18} /> Admin panel</SideLink>}
        </nav>
        <div className="side-section">Your boards</div>
        <nav className="side-boards" aria-label="Your boards">
          {(boards ?? []).length === 0 && <p className="side-empty">No boards yet</p>}
          {(boards ?? []).map((b) => (
            <Link key={b.id} href={`/b/${b.code}`} className="side-board" title={b.name}>
              <span className={`board-chip${boardBgIsLight(b.background) ? " is-light" : ""}`} style={{ background: boardBgThumb(b.background, b.code) }}>{b.code.slice(0, 2)}</span>
              <span className="side-board-name">{b.name}</span>
            </Link>
          ))}
        </nav>
      </aside>

      <main className="page"><PageTransition>{children}</PageTransition></main>
      <MenuCloser />
      <SearchShortcut />
      <BoardSwitcher />
    </div>
  );
}
