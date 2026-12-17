import Link from "next/link";
import { redirect } from "next/navigation";
import { joinBoardByLink } from "@/app/(app)/b/share-actions";
import { LogoMark } from "@/components/brand";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata = { title: "Join board" };
type Params = Promise<{ token: string; slug?: string[] }>;

// Opened from a board invite link (/invite/b/<token>/<board-name>), like
// Trello's. The visitor must be signed in (the proxy sends them to /login and
// back here). Nothing changes until they press "Join board".
export default async function JoinBoardPage({ params }: { params: Params }) {
  await requireMe();
  const { token } = await params;
  const valid = /^[A-Za-z0-9]{32}$/.test(token);
  const supabase = await supabaseServer();
  const { data } = valid ? await supabase.rpc("board_link_info", { p_token: token }) : { data: null };
  const info = data?.[0];

  if (info?.already_member) redirect(`/b/${info.board_code}`);

  return (
    <div className="page-inner narrow-page">
      <section className="panel join">
        <LogoMark size={44} />
        {info ? (
          <>
            <h1>Join “{info.board_name}”?</h1>
            <p className="lede">You were invited to the board <b>{info.board_code}</b> as {info.role === "client" ? "a client (view only)" : "an editor (add and move cards)"}.</p>
            <form action={joinBoardByLink} className="join-actions">
              <input type="hidden" name="token" value={token} />
              <SubmitButton className="btn btn-primary btn-lg">Join board</SubmitButton>
              <Link href="/boards" className="btn btn-light btn-lg">Not now</Link>
            </form>
          </>
        ) : (
          <>
            <h1>This invite link does not work</h1>
            <p className="lede">It may have been deleted or replaced. Ask the person who sent it for a new link.</p>
            <div className="join-actions"><Link href="/boards" className="btn btn-dark">Go to your boards</Link></div>
          </>
        )}
      </section>
    </div>
  );
}
