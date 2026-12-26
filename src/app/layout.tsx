import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, DM_Sans } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
// Theme "RohTre Bold" (new-ui-rohtrello branch, 2026-12-16). Loaded after
// globals.css so its colours, fonts and motion win. Remove this import to get
// the classic look back (also kept on branch default-theme-rohtrello).
import "./theme-rohtre-bold.css";
// Theme "Creator Red" (attempt 6, 2026-12-16, owner's pick): clean light
// grey and white, bright red for actions and the logo, charcoal chrome; on
// top of RohTre Bold. Remove this import to get RohTre Bold back.
// Sandstone is kept as tag theme-sandstone-2026-12-16.
import "./theme-creator-red.css";
// OpenRouter-style interface layer (2026-12-16): shapes, borders, spacing and
// motion like openrouter.ai, keeping our colours and fonts.
import "./theme-or.css";
import { PressLoader } from "@/components/press-loader";
import { TabSlider } from "@/components/tab-slider";
import { Motion } from "@/components/motion";
import "./theme-unify.css";
// The UI standard (docs/ui-standard.md): tokens and shared rules, loaded last.
import "./theme-standard.css";
// Phone layout (max-width 760px only); desktop is untouched.
import "./theme-mobile.css";
import "./theme-hover.css";
import "../styles/tokens.css"; // production UI tokens (PRODUCTION_UI.md); only --ui-* names, no visual change yet
import "../styles/core.css"; // production UI parts (src/components/ui/core); only .ui-* classes, no old screen uses them yet
import "../styles/shell.css"; // production UI app frame: top bar, sidebar, dock, inbox, board switcher (.sh-* classes)
import "../styles/board.css"; // production UI board page: bar, views, list menu, quick edit, card pickers (.bd-* classes)
import "../styles/panels.css"; // production UI board panels: menu, share, filter, notifications, power-ups, automation (.bd-* classes)
import "../styles/card.css"; // production UI opened card: window, sections, A/B test, reader, comments (.cd-* classes)
import "../styles/pages.css"; // production UI app pages: Home, Templates, Archived, Search, Planner (.pg-* classes)
import "../styles/public.css"; // production UI public pages: sign in, sign up, join a board, API docs (.pb-* classes)
import "../styles/admin.css"; // production UI admin panel (.ad-* classes)
import "../styles/studio.css"; // production UI profile page, our video studio (.vs-* classes)
import "../styles/small.css"; // production UI on phones and tablets: frame, touch sizes, text boxes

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
  themeColor: "#232326",
  viewportFit: "cover", // lets styles keep clear of the notch and the home bar
  interactiveWidget: "resizes-content", // popups stay above the phone's keyboard
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const sidebarClosed = jar.get("rt-sidebar")?.value === "closed";
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${dmSans.variable} ${bricolage.variable}`} data-sidebar={sidebarClosed ? "closed" : undefined} suppressHydrationWarning>
      <body>{children}<PressLoader /><TabSlider /><Motion /></body>
    </html>
  );
}
