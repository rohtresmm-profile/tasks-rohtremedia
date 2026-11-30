import type { Metadata, Viewport } from "next";
import { Azeret_Mono } from "next/font/google";
import "./globals.css";

// Font (decided 2026-11-30 by the owner): Azeret Mono for the whole app,
// variable weight 100 to 900. SIL Open Font License 1.1, verified 2026-11-30:
// https://github.com/google/fonts/blob/main/ofl/azeretmono/OFL.txt
// next/font downloads it at build time and serves it from this app.
// The same font fills --font-sans and --font-mono, so every style uses it.
const azeret = Azeret_Mono({ variable: "--font-sans", subsets: ["latin"], display: "swap" });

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
    <html lang="en" className={azeret.variable}>
      <body>{children}</body>
    </html>
  );
}
