import { Avatar, Flash, tint } from "@/components/brand";
import { IconPlus } from "@/components/icons";
import { requireOwner } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { addMember, createBoard, createLogin, removeMember } from "./actions";

export const metadata = { title: "People & access" };
type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminPage({ searchParams }: { searchParams: Search }) {
  await requireOwner();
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
  const boardCount = (id: string) => (members ?? []).filter((m) => m.user_id === id).length;
  const assignable = (people ?? []).filter((p) => !p.is_owner);

  return (
    <div className="page-inner">
      <Flash ok={ok} error={error} />
      <div className="page-head">
        <div>
          <p className="eyebrow">Owner</p>
          <h1>People &amp; access</h1>
          <p className="lede">Create logins, create boards, and decide who works on which board.</p>
        </div>
      </div>

      <div className="two-col">
        <section className="panel">
          <header className="panel-head">
            <h2>People <span className="count">{(people ?? []).length}</span></h2>
            <p>Everyone with a login. Only people you create here can sign in.</p>
          </header>
          <ul className="people">
            {(people ?? []).map((p) => (
              <li key={p.id}>
                <Avatar name={p.name || p.email} size={32} />
                <div className="people-text">
                  <strong>{p.name || "No name yet"}</strong>
                  <span>{p.email}</span>
                </div>
                {p.is_owner ? (
                  <span className="role-pill role-pill-dark">owner</span>
                ) : (
                  <span className="muted-sm">{boardCount(p.id)} board{boardCount(p.id) === 1 ? "" : "s"}</span>
                )}
              </li>
            ))}
          </ul>
        </section>

        <div className="stack-col">
          <section className="panel">
            <header className="panel-head">
              <h2>Create a login</h2>
              <p>Give the first password privately. They can change it under Account.</p>
            </header>
            <form action={createLogin} className="form">
              <label className="field"><span>Name</span><input name="name" maxLength={80} required /></label>
              <label className="field"><span>Email</span><input name="email" type="email" required /></label>
              <label className="field">
                <span>First password</span>
                <input name="password" type="text" minLength={12} required autoComplete="off" placeholder="12 characters or more" />
              </label>
              <div className="form-actions"><button type="submit" className="btn btn-dark">Create login</button></div>
            </form>
          </section>

          <section className="panel" id="new-board">
            <header className="panel-head">
              <h2>Create a board</h2>
              <p>One board per client or channel. The code starts every card number, like TFT-042.</p>
            </header>
            <form action={createBoard} className="form">
              <label className="field"><span>Board name</span><input name="name" maxLength={80} required placeholder="TFT Gaming" /></label>
              <div className="form-grid">
                <label className="field"><span>Code</span><input name="code" maxLength={6} required placeholder="TFT" className="upper" /></label>
                <label className="field"><span>Client (optional)</span><input name="client_name" maxLength={120} /></label>
              </div>
              <div className="form-actions"><button type="submit" className="btn btn-primary"><IconPlus size={16} /> Create board</button></div>
            </form>
          </section>
        </div>
      </div>

      <h2 className="section-title">Board access</h2>
      {(boards ?? []).length === 0 && <p className="muted-sm">Create a board first.</p>}
      <div className="access-grid">
        {(boards ?? []).map((b) => {
          const list = (members ?? []).filter((m) => m.board_id === b.id);
          return (
            <section key={b.id} className="panel access-card">
              <header className="access-head">
                <span className="board-chip board-chip-lg" style={{ background: tint(b.code) }}>{b.code.slice(0, 2)}</span>
                <div>
                  <strong>{b.name}</strong>
                  <span className="mono-sm">{b.code}{b.client_name ? ` · ${b.client_name}` : ""}</span>
                </div>
              </header>
              {list.length === 0 ? (
                <p className="muted-sm pad">Nobody on this board yet.</p>
              ) : (
                <ul className="people people-tight">
                  {list.map((m) => (
                    <li key={m.user_id}>
                      <Avatar name={personName.get(m.user_id) ?? "?"} size={26} />
                      <div className="people-text"><strong>{personName.get(m.user_id) ?? "Unknown"}</strong></div>
                      <span className={`role-pill role-${m.role}`}>{m.role}</span>
                      <form action={removeMember}>
                        <input type="hidden" name="board_id" value={b.id} />
                        <input type="hidden" name="user_id" value={m.user_id} />
                        <button type="submit" className="btn-text" aria-label={`Remove ${personName.get(m.user_id) ?? "member"}`}>Remove</button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
              <form action={addMember} className="inline-form">
                <input type="hidden" name="board_id" value={b.id} />
                <select name="user_id" required defaultValue="" aria-label="Person">
                  <option value="" disabled>Add a person…</option>
                  {assignable.map((p) => (
                    <option key={p.id} value={p.id}>{p.name || p.email}</option>
                  ))}
                </select>
                <select name="role" required defaultValue="editor" aria-label="Role">
                  <option value="manager">Manager</option>
                  <option value="editor">Editor</option>
                  <option value="client">Client</option>
                </select>
                <button type="submit" className="btn btn-light">Save</button>
              </form>
            </section>
          );
        })}
      </div>
    </div>
  );
}
