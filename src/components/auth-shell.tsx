// Shared frame for /login and /signup: logo on top, one centred card, two
// small "cards on a board" drawings at the sides (hidden on small screens).
import Link from "next/link";
import { Wordmark } from "@/components/brand";

export function AuthShell({ children, foot }: { children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className="pb-auth">
      <div className="pb-deco" data-side="left" aria-hidden="true">
        <b>SCRIPTING · 02</b>
        <span><i />Best 5 comps<em>●●●○○○○</em></span>
        <span><i data-dark="" />Patch notes<em>●○○○○○○</em></span>
      </div>
      <div className="pb-deco" data-side="right" aria-hidden="true">
        <b>PUBLISHED · 06</b>
        <span data-thumb="">5 MISTAKES</span>
        <span>Hidden combos<em data-soon="">D-03</em></span>
      </div>

      <Link href="/" className="pb-auth-logo" aria-label="Rohtrello home"><Wordmark by size={36} /></Link>
      <main className="pb-auth-box">{children}</main>
      {foot}
    </div>
  );
}
