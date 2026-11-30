import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
import Script from "next/script";
import "./globals.css";

// Font (decided 2026-11-30 by the owner): Onest for the whole app,
// variable weight 100 to 900. SIL Open Font License 1.1, verified 2026-11-30:
// https://github.com/google/fonts/blob/main/ofl/onest/OFL.txt
// next/font downloads it at build time and serves it from this app.
// Codes and counters use the same font with tabular numbers (globals.css).
const onest = Onest({ variable: "--font-sans", subsets: ["latin"], display: "swap" });

// Runs before the page paints:
// 1. Landing intro (src/components/landing/intro.tsx) plays once per tab
//    session. Only "/" shows it; elsewhere, or once seen, <html> gets
//    "intro-seen" and CSS hides it.
// 2. Sidebar hidden or shown, as last chosen with the ☰ button
//    (src/components/sidebar-toggle.tsx), so the page does not jump.
const INTRO_SEEN_SCRIPT = `try{if(localStorage.getItem("rt-sidebar")==="closed"){document.documentElement.dataset.sidebar="closed"}}catch(e){}try{var d=document.documentElement;if(location.pathname!=="/"||sessionStorage.getItem("rt-intro")){d.classList.add("intro-seen")}else{sessionStorage.setItem("rt-intro","1");setTimeout(function(){d.classList.add("intro-seen")},3200)}}catch(e){document.documentElement.classList.add("intro-seen")}`;

export const metadata: Metadata = {
  title: { default: "Rohtrello by RohTre Media", template: "%s · Rohtrello" },
  description: "Rohtrello by RohTre Media: video production boards.",
  robots: { index: false, follow: false, nocache: true },
};

export const viewport: Viewport = {
  themeColor: "#1b1722",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={onest.variable} suppressHydrationWarning>
      <body>
        <Script id="intro-seen" strategy="beforeInteractive">{INTRO_SEEN_SCRIPT}</Script>
        {children}
      </body>
    </html>
  );
}
