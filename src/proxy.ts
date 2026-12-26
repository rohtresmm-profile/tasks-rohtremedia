// Runs before every page request (Next.js 16 "proxy", formerly middleware).
// 1. Refreshes the Supabase session cookie (getClaims verifies the JWT).
// 2. Sends signed-out visitors to /login (the landing page, /login and
//    /signup are open to everyone). Pages and the database still check
//    access themselves; this is only the fast first gate.
// Pattern: https://supabase.com/docs/guides/auth/server-side/nextjs
// (same as rohtre-vault/src/proxy.ts)
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_CONFIGURED, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/env";

// Pages anyone may open. "/" is the landing page (exact match only).
// /api/cron checks its own secret (CRON_SECRET), /api/v1 its API keys and
// /api/calendar its private link token (Calendar feed Power-Up),
// so none of them is sent to /login.
const PUBLIC_PATHS = ["/login", "/signup", "/auth/signout", "/auth/callback", "/api/cron", "/api/v1", "/api/calendar", "/developers"];
// /b/TFV.json: the whole board as JSON (admins), served by /api/boards/TFV/export.
const BOARD_JSON = /^\/b\/([A-Za-z0-9]{1,6})\.json$/;
const SIGNED_OUT_ONLY = ["/login", "/signup"];

export async function proxy(request: NextRequest) {
  if (!SUPABASE_CONFIGURED) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;
  const isPublic = path === "/" || PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

  // Already signed in: skip the sign-in and sign-up pages.
  if (signedIn && SIGNED_OUT_ONLY.includes(path)) {
    const url = request.nextUrl.clone();
    url.pathname = "/boards";
    url.search = "";
    const redirect = NextResponse.redirect(url);
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    return redirect;
  }

  if (!signedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = path === "/boards" ? "" : `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    const redirect = NextResponse.redirect(url);
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    return redirect;
  }

  const asJson = BOARD_JSON.exec(path);
  if (asJson && signedIn) {
    const url = request.nextUrl.clone();
    url.pathname = `/api/boards/${asJson[1].toUpperCase()}/export`;
    const rewrite = NextResponse.rewrite(url, { request });
    for (const c of response.cookies.getAll()) rewrite.cookies.set(c);
    rewrite.headers.set("Cache-Control", "private, no-store");
    return rewrite;
  }

  // Signed-in pages carry session cookies: never cache them in a shared cache.
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
