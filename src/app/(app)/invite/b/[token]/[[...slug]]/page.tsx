import { redirect } from "next/navigation";
import { joinBoardByLink } from "@/app/(app)/b/share-actions";
import { LogoMark } from "@/components/brand";
import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { Button } from "@/components/ui/core/button";
import { Submit } from "@/components/ui/core/submit";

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
    <div className="pg">
      <section className="pb-join">
        <LogoMark size={44} />
        {info ? (
          <>
            <h1 className="pg-title">Join “{info.board_name}”?</h1>
            <p>You were invited to the board <b>{info.board_code}</b> as {info.role === "client" ? "a client (view only)" : "an editor (add and move cards)"}.</p>
            <form action={joinBoardByLink}>
              <input type="hidden" name="token" value={token} />
              <Submit>Join board</Submit>
              <Button href="/boards">Not now</Button>
            </form>
          </>
        ) : (
          <>
            <h1 className="pg-title">This invite link does not work</h1>
            <p>It may have been deleted or replaced. Ask the person who sent it for a new link.</p>
            <div><Button kind="primary" href="/boards">Go to your boards</Button></div>
          </>
        )}
      </section>
    </div>
  );
}
