import { requireMe } from "@/lib/auth";
import { Nav } from "../nav";
import { changePassword, updateName } from "./actions";

export const metadata = { title: "Your account" };
type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function AccountPage({ searchParams }: { searchParams: Search }) {
  const me = await requireMe();
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : "";
  const ok = typeof sp.ok === "string" ? sp.ok : "";

  return (
    <>
      <Nav me={me} />
      <main className="narrow">
        <h1>Your account</h1>
        <p className="muted mono">{me.email}</p>
        {error && <p className="bad" role="alert">{error}</p>}
        {ok && <p className="ok" role="status">{ok}</p>}

        <h2>Name</h2>
        <form action={updateName} className="stack">
          <label>
            Shown to people on your boards
            <input name="name" defaultValue={me.name} maxLength={80} required />
          </label>
          <button type="submit">Save name</button>
        </form>

        <h2>Password</h2>
        <form action={changePassword} className="stack">
          <label>
            New password (at least 12 characters)
            <input name="password" type="password" autoComplete="new-password" minLength={12} required />
          </label>
          <label>
            Repeat it
            <input name="repeat" type="password" autoComplete="new-password" minLength={12} required />
          </label>
          <button type="submit">Change password</button>
        </form>
      </main>
    </>
  );
}
