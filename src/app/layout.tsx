import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

// Fonts. Trello's app font, Atlassian Sans, is Atlassian's own version of Inter,
// and Atlassian Mono is based on JetBrains Mono
// (verified 2026-11-28: https://atlassian.design/foundations/typography/product-typefaces-and-scale).
// Atlassian's fonts may not be used outside Atlassian products, so we use the
// open originals they are based on. Both are under the SIL Open Font License 1.1
// (verified: https://github.com/rsms/inter/blob/master/LICENSE.txt and
//  https://github.com/JetBrains/JetBrainsMono/blob/master/OFL.txt).
// next/font downloads them at build time and serves them from this app.
const inter = Inter({ variable: "--font-sans", subsets: ["latin"], display: "swap" });
const mono = JetBrains_Mono({ variable: "--font-mono", subsets: ["latin"], weight: ["400", "500"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "RohTre Tasks", template: "%s · RohTre Tasks" },
  description: "Video task boards for RohTre Media.",
  robots: { index: false, follow: false, nocache: true },
};

export const viewport: Viewport = {
  themeColor: "#0b0b0c",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
