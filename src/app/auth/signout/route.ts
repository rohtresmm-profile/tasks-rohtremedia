// Clears a session that no longer has a profile (for example a login the
// owner deleted). Pages cannot change cookies, so requireMe() sends such
// visitors here; this handler signs them out and returns them to /login.
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/login", request.url));
}
