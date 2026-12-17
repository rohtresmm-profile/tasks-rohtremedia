import { requireAdmin } from "@/lib/auth";
import { SecretBox } from "@/components/admin/secret-box";
import { Avatar, Flash } from "@/components/brand";
import { daysUntil, fmtDate } from "@/lib/format";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cancelInvite, invitePerson, resendInvite } from "../actions";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata = { title: "Invites · Admin" };
type Search = Promise<Record<string, string | string[] | undefined>>;

// Invites: who has been invited but has not created a login yet. The allowlist
// table has no API access at all, so it is read with the secret key, on the
// server, only after requireAdmin() below.
export default async function InvitesPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin(); // pages render alongside the layout, so each checks too
  const sp = await searchParams;
  const { data } = await supabaseAdmin()
    .from("login_allowlist")
    .select("email, invited_name, invite_expires_at, failed_attempts, added_at")
    .is("claimed_at", null)
    .not("invite_code_hash", "is", null)
    .order("added_at", { ascending: false });
  const invites = data ?? [];

  return (
    <>
      <Flash ok={typeof sp.ok === "string" ? sp.ok : ""} error={typeof sp.error === "string" ? sp.error : ""} />
      <SecretBox />
      <div className="two-col">
        <section className="panel">
          <header className="panel-head">
            <h2>Invite a person</h2>
            <p>They get a one-time code and create their own login at /signup. The code runs out after 7 days and stops after 5 wrong tries.</p>
          </header>
          <form action={invitePerson} className="form">
            <input type="hidden" name="back" value="/admin/invites" />
            <label className="field"><span>Name</span><input name="name" maxLength={80} required /></label>
            <label className="field"><span>Email</span><input name="email" type="email" required /></label>
            <div className="form-actions"><SubmitButton className="btn btn-primary">Create invite code</SubmitButton></div>
          </form>
          <p className="hint">After they sign up, add them to boards from People.</p>
        </section>

        <section className="panel">
          <header className="panel-head">
            <h2>Waiting to sign up <span className="count">{invites.length}</span></h2>
            <p>Lost or expired code? Make a new one; the old code stops working.</p>
          </header>
          {invites.length === 0 ? (
            <p className="muted-sm">No open invites.</p>
          ) : (
            <ul className="people people-flat">
              {invites.map((i) => {
                const left = daysUntil(i.invite_expires_at);
                const expired = left !== null && left <= 0;
                const locked = i.failed_attempts >= 5;
                return (
                  <li key={i.email}>
                    <Avatar name={i.invited_name || i.email} size={30} />
                    <div className="people-text">
                      <strong>{i.invited_name || i.email}</strong>
                      <span>{i.email} · sent {fmtDate(i.added_at)}</span>
                    </div>
                    {expired ? <span className="status status-bad">Expired</span>
                      : locked ? <span className="status status-bad">Locked</span>
                      : <span className="status status-ok">{left} day{left === 1 ? "" : "s"} left</span>}
                    <form action={resendInvite}>
                      <input type="hidden" name="email" value={i.email} />
                      <SubmitButton className="btn btn-light btn-sm">New code</SubmitButton>
                    </form>
                    <form action={cancelInvite}>
                      <input type="hidden" name="email" value={i.email} />
                      <SubmitButton className="btn-text">Cancel</SubmitButton>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
