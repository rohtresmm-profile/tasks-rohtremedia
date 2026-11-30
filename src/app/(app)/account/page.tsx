import { Avatar, Flash } from "@/components/brand";
import { PasswordInput } from "@/components/password-input";
import { requireMe } from "@/lib/auth";
import { changePassword, updateName } from "./actions";

export const metadata = { title: "Account" };
type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function AccountPage({ searchParams }: { searchParams: Search }) {
  const me = await requireMe();
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : "";
  const ok = typeof sp.ok === "string" ? sp.ok : "";

  return (
    <div className="page-inner narrow-page">
      <Flash ok={ok} error={error} />
      <div className="page-head">
        <div>
          <p className="eyebrow">Settings</p>
          <h1>Account</h1>
        </div>
      </div>

      <section className="panel profile-panel">
        <Avatar name={me.name || me.email} size={56} />
        <div>
          <strong>{me.name || "No name yet"}</strong>
          <span className="mono-sm">{me.email}</span>
          {me.isOwner && <span className="role-pill role-pill-dark">Admin</span>}
        </div>
      </section>

      <section className="panel">
        <header className="panel-head">
          <h2>Display name</h2>
          <p>Shown to people on your boards.</p>
        </header>
        <form action={updateName} className="form">
          <label className="field">
            <span>Name</span>
            <input name="name" defaultValue={me.name} maxLength={80} required />
          </label>
          <div className="form-actions">
            <button type="submit" className="btn btn-dark">Save name</button>
          </div>
        </form>
      </section>

      <section className="panel">
        <header className="panel-head">
          <h2>Password</h2>
          <p>At least 12 characters. You stay signed in on this device.</p>
        </header>
        <form action={changePassword} className="form">
          <div className="form-grid">
            <label className="field">
              <span>New password</span>
              <PasswordInput name="password" autoComplete="new-password" minLength={12} required />
            </label>
            <label className="field">
              <span>Repeat it</span>
              <PasswordInput name="repeat" autoComplete="new-password" minLength={12} required />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-dark">Change password</button>
          </div>
        </form>
      </section>
    </div>
  );
}
