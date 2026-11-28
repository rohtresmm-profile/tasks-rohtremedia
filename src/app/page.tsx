import { requireMe } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { Nav } from "./nav";

// Phase 2 home: who you are and which boards you can open.
// Becomes the real board list in phase 3.
type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function Home({ searchParams }: { searchParams: Search }) {
  const me = await requireMe();
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : "";
  const supabase = await supabaseServer();

  // Row-level security returns only the boards this person may see.
  const { data: boards } = await supabase.from("boards").select("id, name, code, client_name").is("archived_at", null).order("name");
  const { data: roles } = await supabase.from("board_members").select("board_id, role").eq("user_id", me.id);
  const roleOf = new Map((roles ?? []).map((r) => [r.board_id, r.role]));

  return (
    <>
      <Nav me={me} />
      <main>
        {error && <p className="bad" role="alert">{error}</p>}
        <h1>Your boards</h1>
        <p className="muted">
          Signed in as {me.email}
          {me.isOwner ? " · owner (sees every board)" : ""}
        </p>
        {boards && boards.length > 0 ? (
          <table>
            <tbody>
              {boards.map((b) => (
                <tr key={b.id}>
                  <td><span className="mono">{b.code}</span> {b.name}</td>
                  <td>{b.client_name}</td>
                  <td className="mono">{roleOf.get(b.id) ?? (me.isOwner ? "owner" : "")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>No boards yet.{me.isOwner ? " Create one on the Owner page." : " Ask the owner to add you to a board."}</p>
        )}
        <p className="muted">Opening a board (lists and cards) comes in phase 3.</p>
      </main>
    </>
  );
}
