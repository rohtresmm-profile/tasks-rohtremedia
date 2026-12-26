// Frame of /login and /signup (owner, 2026-12-26): the form on the left, a
// slowly turning Rohtrello object on the right, all in one screen without
// scrolling. The frame is a layout, so the object keeps turning when you go
// from one page to the other.
import Link from "next/link";
import { AuthScene } from "@/components/auth-scene";
import { Wordmark } from "@/components/brand";

export function AuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="pb-auth">
      <div className="pb-auth-side">
        <Link href="/" className="pb-auth-logo" aria-label="Rohtrello home"><Wordmark by size={36} animated /></Link>
        {children}
      </div>
      <AuthScene />
    </div>
  );
}

export function AuthBox({ title, text, tag, foot, children }: { title: string; text: string; tag?: string; foot: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <main className="pb-auth-box">
        <header className="pb-auth-head">
          <h1>{title}{tag && <span className="ui-tag" data-tone="brand">{tag}</span>}</h1>
          <p>{text}</p>
        </header>
        {children}
      </main>
      {foot}
    </>
  );
}
