import { requireAdmin } from "@/lib/auth";
import { SecretBox } from "@/components/admin/secret-box";
import { Avatar, Flash } from "@/components/brand";
import { daysUntil, fmtDate } from "@/lib/format";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cancelInvite, invitePerson, resendInvite } from "../actions";
import { Group, Setting } from "@/components/ui/core/setting";
import { Submit } from "@/components/ui/core/submit";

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
      <div className="ad-stack">
        <Group title="Invite a person" text="They get a one-time code and create their own login at /signup. The code runs out after 7 days and stops after 5 wrong tries.">
          <form action={invitePerson} className="ad-box">
            <input type="hidden" name="back" value="/admin/invites" />
            <Setting as="label" title="Name"><input className="ui-input ad-input" name="name" maxLength={80} required /></Setting>
            <Setting as="label" title="Email"><input className="ui-input ad-input" name="email" type="email" required /></Setting>
            <div className="ad-foot">
              <span>After they sign up, add them to boards from People.</span>
              <Submit size="md">Create invite code</Submit>
            </div>
          </form>
        </Group>

        <Group title="Waiting to sign up" count={invites.length} text="Lost or expired code? Make a new one; the old code stops working.">
          <ul className="ad-box">
            {invites.length === 0 && <li className="ad-none">No open invites.</li>}
            {invites.map((i) => {
              const left = daysUntil(i.invite_expires_at);
              const expired = left !== null && left <= 0;
              const locked = i.failed_attempts >= 5;
              return (
                <Setting key={i.email} as="li" media={<Avatar name={i.invited_name || i.email} size={32} />}
                  title={i.invited_name || i.email} text={`${i.email} · sent ${fmtDate(i.added_at)}`}>
                  <div className="ad-ctl">
                    {expired ? <span className="ui-tag" data-tone="bad">Expired</span>
                      : locked ? <span className="ui-tag" data-tone="bad">Locked</span>
                      : <span className="ui-tag" data-tone="ok">{left} day{left === 1 ? "" : "s"} left</span>}
                    <form action={resendInvite}>
                      <input type="hidden" name="email" value={i.email} />
                      <Submit kind="secondary" size="sm">New code</Submit>
                    </form>
                    <form action={cancelInvite}>
                      <input type="hidden" name="email" value={i.email} />
                      <Submit kind="secondary" size="sm" risky>Cancel</Submit>
                    </form>
                  </div>
                </Setting>
              );
            })}
          </ul>
        </Group>
      </div>
    </>
  );
}
