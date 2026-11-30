import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";

// Font (decided 2026-11-30 by the owner): Onest for the whole app,
// variable weight 100 to 900. SIL Open Font License 1.1, verified 2026-11-30:
// https://github.com/google/fonts/blob/main/ofl/onest/OFL.txt
// next/font downloads it at build time and serves it from this app.
// Codes and counters use the same font with tabular numbers (globals.css).
const onest = Onest({ variable: "--font-sans", subsets: ["latin"], display: "swap" });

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
  themeColor: "#1b1722",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const sidebarClosed = (await cookies()).get("rt-sidebar")?.value === "closed";
  return (
    <html lang="en" className={onest.variable} data-sidebar={sidebarClosed ? "closed" : undefined} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
