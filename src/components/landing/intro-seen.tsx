"use client";

// Marks the landing intro as seen for this browser session (a session cookie,
// so it plays again after the browser is closed). Read by src/app/page.tsx.
import { useEffect } from "react";

export function IntroSeen() {
  useEffect(() => {
    document.cookie = "rt-intro=1; path=/; samesite=lax";
  }, []);
  return null;
}
