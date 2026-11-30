import Link from "next/link";
import { Avatar, Wordmark, tint } from "@/components/brand";
import { IconBoards, IconKey, IconLogout, IconPalette, IconPeople, IconPlus, IconSearch, IconUser } from "@/components/icons";
import { SideLink } from "@/components/side-link";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { signOut } from "../actions";

// App frame for every signed-in page: ink top bar, left sidebar with the
// boards you can open, and the page on the right (Trello-style layout, our look).
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  const supabase = await supabaseServer();
  const { data: boards } = await supabase.from("boards").select("id, name, code").is("archived_at", null).order("name");
  const display = me.name || me.email;

  return (
    <div className="app">
      <header className="topbar">
        <Link href="/boards" className="topbar-brand" aria-label="RohTre Tasks home">
          <Wordmark />
        </Link>
        <div className="topbar-search" aria-disabled="true" title="Search arrives with cards (phase 3)">
          <IconSearch size={16} />
          <span>Search cards</span>
          <kbd>/</kbd>
        </div>
        {me.isOwner && (
          <Link href="/admin#new-board" className="btn btn-primary btn-sm topbar-create"><IconPlus size={15} /> Create</Link>
        )}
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
              <Link href="/account" className="menu-item"><IconUser size={16} /> Account</Link>
              <form action={signOut}>
                <button type="submit" className="menu-item"><IconLogout size={16} /> Sign out</button>
              </form>
            </div>
          </details>
        </div>
      </header>

      <aside className="sidebar">
        <div className="workspace">
          <span className="workspace-badge">R</span>
          <div>
            <strong>RohTre Media</strong>
            <span>{me.isOwner ? "Owner" : "Workspace"}</span>
          </div>
        </div>
        <nav className="side-nav" aria-label="Main">
          <SideLink href="/boards" exact><IconBoards size={18} /> Boards</SideLink>
          <SideLink href="/design"><IconPalette size={18} /> Board design</SideLink>
          {me.isOwner && <SideLink href="/admin"><IconPeople size={18} /> People &amp; access</SideLink>}
          <SideLink href="/account"><IconKey size={18} /> Account</SideLink>
        </nav>
        <div className="side-section">Your boards</div>
        <nav className="side-boards" aria-label="Your boards">
          {(boards ?? []).length === 0 && <p className="side-empty">No boards yet</p>}
          {(boards ?? []).map((b) => (
            <Link key={b.id} href="/boards" className="side-board" title={b.name}>
              <span className="board-chip" style={{ background: tint(b.code) }}>{b.code.slice(0, 2)}</span>
              <span className="side-board-name">{b.name}</span>
            </Link>
          ))}
        </nav>
      </aside>

      <main className="page">{children}</main>
    </div>
  );
}
