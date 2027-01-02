import type { Metadata } from "next";
import { Suspense } from "react";
import { Space_Mono, VT323 } from "next/font/google";
import "katex/dist/katex.min.css";
import "./globals.css";
import { paletteCss } from "@/lib/palettes";
import { THEMES } from "@/db/schema";
import { Starfield } from "./starfield";
import { NavTracker } from "./back-link";
import { ThemeFavicon } from "./theme-favicon";
import { BusyCursor } from "./busy-cursor";
import { FieldHint } from "./field-hint";

// Retro terminal type: Space Mono for all text, VT323 (pixel) for headings.
const spaceMono = Space_Mono({
  variable: "--font-space-mono",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
});

const vt323 = VT323({
  variable: "--font-vt323",
  subsets: ["latin", "latin-ext"],
  weight: "400",
});

// Not on the login page: it always uses the default look (Twilight); your theme applies once you're signed in.
const APPEARANCE_SCRIPT = `try{if(location.pathname.indexOf("/login")===0)throw 0;var a=JSON.parse(localStorage.getItem("appearance")||"{}"),d=document.documentElement;if(a.mode)d.dataset.mode=a.mode;if(${JSON.stringify(THEMES)}.indexOf(a.theme)>=0)d.dataset.theme=a.theme;if(a.palette)d.dataset.palette=a.palette}catch(e){}`;

// Fetching papers or a paper's full text can take a while; allow up to 5 minutes (Vercel's free maximum).
export const maxDuration = 300;

// The site's public address, for link previews (absolute image URLs). Set on Vercel as BETTER_AUTH_URL.
const siteUrl =
  process.env.BETTER_AUTH_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");

const description = "Your daily astro-ph, notes, and annotations.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Winnow",
  description,
  applicationName: "Winnow",
  // Drawn in your theme's colours (src/app/planet.svg); the page then keeps it in step as you change theme.
  icons: { icon: [{ url: "/planet.svg", type: "image/svg+xml" }] },
  // Link previews (iMessage, Slack, Discord, social). The image comes from opengraph-image.tsx.
  openGraph: { title: "Winnow", description, siteName: "Winnow", type: "website", url: "/" },
  twitter: { card: "summary_large_image", title: "Winnow", description },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-mode="system"
      data-theme="twilight"
      data-palette="classic"
      // The script below may change data-mode/data-theme before React hydrates.
      suppressHydrationWarning
      className={`${spaceMono.variable} ${vt323.variable} h-full antialiased`}
    >
      <head>
        {/* Apply your saved appearance before first paint (no light/dark flash). Settings page keeps it in sync. */}
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_SCRIPT }} />
        <style dangerouslySetInnerHTML={{ __html: paletteCss() }} />
      </head>
      <body className="relative isolate flex min-h-full flex-col">
        <Starfield />
        <Suspense>
          <NavTracker />
        </Suspense>
        <ThemeFavicon />
        <BusyCursor />
        <FieldHint />
        {children}
      </body>
    </html>
  );
}
