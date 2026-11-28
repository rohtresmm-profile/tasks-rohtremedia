import { requireOwner } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { Nav } from "../nav";
import { addMember, createBoard, createLogin, removeMember } from "./actions";

export const metadata = { title: "Owner" };
type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminPage({ searchParams }: { searchParams: Search }) {
  const me = await requireOwner();
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : "";
  const ok = typeof sp.ok === "string" ? sp.ok : "";
  const supabase = await supabaseServer();

  const [{ data: people }, { data: boards }, { data: members }] = await Promise.all([
    supabase.from("profiles").select("id, name, email, is_owner").order("name"),
    supabase.from("boards").select("id, name, code, client_name").is("archived_at", null).order("name"),
    supabase.from("board_members").select("board_id, user_id, role"),
  ]);
  const personName = new Map((people ?? []).map((p) => [p.id, p.name || p.email]));

  return (
    <>
      <Nav me={me} />
      <main>
        <h1>Owner</h1>
        {error && <p className="bad" role="alert">{error}</p>}
        {ok && <p className="ok" role="status">{ok}</p>}

        <h2>People</h2>
        <table>
          <tbody>
            {(people ?? []).map((p) => (
              <tr key={p.id}>
                <td>{p.name || "(no name)"}</td>
                <td className="mono">{p.email}</td>
                <td className="mono">{p.is_owner ? "owner" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h3>Create a login</h3>
        <form action={createLogin} className="row">
          <input name="name" placeholder="Name" maxLength={80} required />
          <input name="email" type="email" placeholder="Email" required />
          <input name="password" type="text" placeholder="First password (12+ characters)" minLength={12} required autoComplete="off" />
          <button type="submit">Create login</button>
        </form>

        <h2>Boards</h2>
        <form action={createBoard} className="row">
          <input name="name" placeholder="Board name (e.g. TFT Gaming)" maxLength={80} required />
          <input name="code" placeholder="Code (e.g. TFT)" maxLength={6} required />
          <input name="client_name" placeholder="Client (optional)" maxLength={120} />
          <button type="submit">Create board</button>
        </form>

        {(boards ?? []).map((b) => {
          const list = (members ?? []).filter((m) => m.board_id === b.id);
          return (
            <section key={b.id} className="card">
              <h3>
                <span className="mono">{b.code}</span> {b.name} <span className="muted">{b.client_name}</span>
              </h3>
              {list.length === 0 && <p className="muted">No members yet.</p>}
              <table>
                <tbody>
                  {list.map((m) => (
                    <tr key={m.user_id}>
                      <td>{personName.get(m.user_id) ?? m.user_id}</td>
                      <td className="mono">{m.role}</td>
                      <td>
                        <form action={removeMember}>
                          <input type="hidden" name="board_id" value={b.id} />
                          <input type="hidden" name="user_id" value={m.user_id} />
                          <button type="submit" className="link">Remove</button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <form action={addMember} className="row">
                <input type="hidden" name="board_id" value={b.id} />
                <select name="user_id" required defaultValue="">
                  <option value="" disabled>Person...</option>
                  {(people ?? [])
                    .filter((p) => !p.is_owner)
                    .map((p) => (
                      <option key={p.id} value={p.id}>{p.name || p.email}</option>
                    ))}
                </select>
                <select name="role" required defaultValue="editor">
                  <option value="manager">manager</option>
                  <option value="editor">editor</option>
                  <option value="client">client</option>
                </select>
                <button type="submit">Add / change role</button>
              </form>
            </section>
          );
        })}
      </main>
    </>
  );
}
