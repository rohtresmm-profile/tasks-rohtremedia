import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Parkinsans } from "next/font/google";
import "./globals.css";

// Fonts (decided 2026-11-30 by the owner).
// - Parkinsans (Red Stone): the whole interface. Variable, 300 to 800.
//   SIL Open Font License 1.1, verified 2026-11-30:
//   https://github.com/google/fonts/blob/main/ofl/parkinsans/OFL.txt
// - JetBrains Mono: card codes, counters, dates and file sizes only.
//   SIL Open Font License 1.1: https://github.com/JetBrains/JetBrainsMono/blob/master/OFL.txt
// next/font downloads both at build time and serves them from this app.
// adjustFontFallback off: next/font has no fallback metrics for Parkinsans yet.
const sans = Parkinsans({ variable: "--font-sans", subsets: ["latin"], display: "swap", adjustFontFallback: false });
const mono = JetBrains_Mono({ variable: "--font-mono", subsets: ["latin"], weight: ["400", "500"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "RohTre Tasks", template: "%s · RohTre Tasks" },
  description: "Video production boards for RohTre Media.",
  robots: { index: false, follow: false, nocache: true },
};

export const viewport: Viewport = {
  themeColor: "#1b1722",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
