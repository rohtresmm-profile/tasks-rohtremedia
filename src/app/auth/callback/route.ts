// Google sends people back here with a one-time code. It becomes a session,
// then the invite is checked and used up (src/lib/invite-accept.ts).
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/auth";
import { NEXT_COOKIE } from "@/lib/google-login";
import { acceptGoogleLogin } from "@/lib/invite-accept";
import { supabaseServer } from "@/lib/supabase/server";

const NOT_INVITED = "That Google account is not invited, or its invite has expired. Use the email your invite was sent to, or ask the owner.";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const jar = await cookies();
  const next = safeNext(jar.get(NEXT_COOKIE)?.value);
  jar.delete(NEXT_COOKIE);
  const fail = (msg: string) => NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(msg)}`, origin));

  const code = searchParams.get("code");
  if (!code) {
    const why = `${searchParams.get("error")} ${searchParams.get("error_code")} ${searchParams.get("error_description")}`;
    if (/access_denied/i.test(why) && !/banned/i.test(why)) return fail("Google sign-in was cancelled.");
    if (/banned/i.test(why)) return fail("This login is suspended. Ask the owner.");
    if (/saving new user|sign-up is closed|signup/i.test(why)) return fail(NOT_INVITED);
    return fail("Google sign-in did not work. Try again, or use your email and password.");
  }

  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return fail("Google sign-in did not finish. Try again.");
  const refused = await acceptGoogleLogin(data.user);
  if (refused) {
    await supabase.auth.signOut();
    return fail(refused);
  }
  return NextResponse.redirect(new URL(next, origin));
}
