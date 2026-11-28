import Link from "next/link";
import type { Me } from "@/lib/auth";
import { signOut } from "./actions";

// Plain top bar until the design phase.
export function Nav({ me }: { me: Me }) {
  return (
    <nav className="nav">
      <Link href="/"><strong>RohTre Tasks</strong></Link>
      <span className="spacer" />
      {me.isOwner && <Link href="/admin">Owner</Link>}
      <Link href="/account">{me.name || me.email}</Link>
      <form action={signOut}>
        <button type="submit" className="link">Sign out</button>
      </form>
    </nav>
  );
}
