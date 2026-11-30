// Shared frame for /login and /signup: logo on top, one centred card, two
// small "cards on a board" drawings at the sides (hidden on small screens).
import Link from "next/link";
import { Wordmark } from "@/components/brand";

export function AuthShell({ children, foot }: { children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className="auth-page">
      <div className="auth-deco auth-deco-left" aria-hidden="true">
        <div className="deco-list">
          <span className="deco-head">SCRIPTING · 02</span>
          <span className="deco-card"><i className="deco-label" style={{ background: "#7c5cd6" }} />Best 5 comps<em>●●●○○○○</em></span>
          <span className="deco-card"><i className="deco-label" style={{ background: "#14a38b" }} />Patch notes<em>●○○○○○○</em></span>
        </div>
      </div>
      <div className="auth-deco auth-deco-right" aria-hidden="true">
        <div className="deco-list">
          <span className="deco-head">PUBLISHED · 06</span>
          <span className="deco-card deco-thumb"><b>5 MISTAKES</b></span>
          <span className="deco-card">Hidden combos<em className="deco-warn">D-03</em></span>
        </div>
      </div>

      <Link href="/" className="auth-logo" aria-label="Rohtrello home"><Wordmark by size={36} /></Link>
      <main className="auth-box">{children}</main>
      {foot}
    </div>
  );
}
