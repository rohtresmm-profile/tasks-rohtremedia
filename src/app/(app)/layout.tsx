import Link from "next/link";
import { Suspense } from "react";
import { LogoMark } from "@/components/brand";
import { boardBgThumb, boardBgIsLight } from "@/lib/board-bg";
import { IconBoards, IconCalendar, IconGridView, IconPeople, IconSearch, IconArchive } from "@/components/icons";
import { AppSwitcher } from "@/components/app-switcher";
import { AccountMenu } from "@/components/shell/account-menu";
import { PageTransition } from "@/components/page-transition";
import { SearchShortcut } from "@/components/search-shortcut";
import { TopbarSearch } from "@/components/topbar-search";
import { BoardSwitcher } from "@/components/shell/board-switcher";
import { CreateBoard } from "@/components/shell/create-board";
import { SideNav } from "@/components/shell/side-nav";
import { NavProgress } from "@/components/nav-progress";
import { SidebarToggle } from "@/components/sidebar-toggle";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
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

  return (
    <div className="app">
      <header className="topbar sh-top">
        <SidebarToggle />
        <AppSwitcher />
        <Link href="/boards" className="sh-brand" aria-label="Rohtrello home">
          {/* the R mark keeps moving on its own (play nudge, yellow card slide, light sweep); no hover effect */}
          <span className="tb-logo"><LogoMark size={32} animated /></span>
          <span className="tb-word">Roh<span>trello</span></span>
        </Link>
        <TopbarSearch />
        <CreateBoard templates={(allBoards ?? []).filter((b) => b.is_template).map((b) => ({ id: b.id, name: b.name }))} />
        <AccountMenu name={me.name} email={me.email} />
        <Suspense fallback={null}><NavProgress /></Suspense>
      </header>

      <aside className="sidebar sh-side">
        <WorkspaceSwitcher current={ws.current} all={ws.all} isAdmin={me.isOwner} />
        <SideNav label="Main" items={[
          { href: "/search", label: "Search", icon: <IconSearch size={18} />, onlyPhone: true },
          { href: "/boards", label: "Boards", icon: <IconBoards size={18} />, exact: true },
          { href: "/planner", label: "Planner", icon: <IconCalendar size={18} /> },
          { href: "/templates", label: "Templates", icon: <IconGridView size={18} /> },
          { href: "/archived", label: "Archived", icon: <IconArchive size={18} /> },
          ...(me.isOwner ? [{ href: "/admin", label: "Admin panel", icon: <IconPeople size={18} /> }] : []),
        ]} />
        <div className="sh-side-label">Your boards</div>
        <nav className="sh-nav" aria-label="Your boards">
          {(boards ?? []).length === 0 && <p className="sh-none">No boards yet</p>}
          {(boards ?? []).map((b) => (
            <Link key={b.id} href={`/b/${b.code}`} className="sh-link sh-board" title={b.name}>
              <span className={`board-chip${boardBgIsLight(b.background) ? " is-light" : ""}`} style={{ background: boardBgThumb(b.background, b.code) }}>{b.code.slice(0, 2)}</span>
              <span className="sh-board-name">{b.name}</span>
            </Link>
          ))}
        </nav>
      </aside>

      <main className="page"><PageTransition>{children}</PageTransition></main>
      <SearchShortcut />
      <BoardSwitcher />
    </div>
  );
}
