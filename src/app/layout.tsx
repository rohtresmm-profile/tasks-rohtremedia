import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, DM_Sans } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
// Theme "RohTre Bold" (new-ui-rohtrello branch, 2026-12-16). Loaded after
// globals.css so its colours, fonts and motion win. Remove this import to get
// the classic look back (also kept on branch default-theme-rohtrello).
import "./theme-rohtre-bold.css";
// Theme "Sage" (attempt 3, 2026-12-16, owner's pick): mild and calm, on top
// of RohTre Bold. Remove this import to get RohTre Bold back. Studio Night
// (attempt 2) is kept as tag theme-studio-night-2026-12-16.
import "./theme-sage.css";
// Theme "RohTre Web" (attempt 4, 2026-12-16): matches rohtremedia.com
// (owner's DESIGN.md). Loaded after Sage and re-colours it. Remove this
// import to get Sage back (also tag theme-sage-2026-12-16).
import "./theme-rohtre-web.css";

// Fonts (owner's choice 2026-12-16, RohTre Bold theme), both SIL Open Font License:
// - DM Sans: all text, buttons, numbers (--font-sans; replaced Hanken Grotesk on 2026-12-16, owner's call)
// - Bricolage Grotesque: headings, titles, landing page (--font-display)
// next/font downloads them at build time and serves them from this app.
const dmSans = DM_Sans({ variable: "--font-sans", subsets: ["latin"], display: "swap", axes: ["opsz"] });
const bricolage = Bricolage_Grotesque({ variable: "--font-display", subsets: ["latin"], display: "swap", axes: ["opsz", "wdth"] });

// No inline scripts here (React 19 warns about <script> in components):
// the sidebar's hidden/shown state is a cookie ("rt-sidebar", set by the ☰
// button in src/components/sidebar-toggle.tsx) that the server reads, so the
// page renders the right way from the first paint. The landing intro uses a
// cookie too (src/app/page.tsx).

export const metadata: Metadata = {
  title: { default: "Rohtrello by RohTre Media", template: "%s · Rohtrello" },
  description: "Rohtrello by RohTre Media: video production boards.",
  robots: { index: false, follow: false, nocache: true },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const sidebarClosed = (await cookies()).get("rt-sidebar")?.value === "closed";
  return (
    <html lang="en" className={`${dmSans.variable} ${bricolage.variable}`} data-sidebar={sidebarClosed ? "closed" : undefined} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
