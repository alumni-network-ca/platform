import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { AppViewport } from "@/components/AppViewport";
import { LanguageProvider } from "@/components/LanguageProvider";
import { Nav } from "@/components/Nav";
import { SchoolProvider } from "@/components/SchoolProvider";
import { schoolBranding } from "@/lib/school";
import { getSchool } from "@/lib/tenant/server";
import { schoolTheme } from "@/lib/theme";

// The design's typeface, served from our own domain (no request to Google from the browser). It sets
// --font-inter, which globals.css reads; the fallback is Arial sized to Inter's metrics, so text doesn't jump
// while the font loads.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

// The page runs edge to edge, under the status bar and the home indicator; bars pad themselves with the safe-area
// insets (docs/design/nav-bar.md §2a). Zoom stays allowed (WCAG 1.4.4).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export async function generateMetadata(): Promise<Metadata> {
  const school = await getSchool();
  // Added to an iPhone's Home Screen, the site opens as its own app, the top bar's colour behind the status bar.
  const appleWebApp = (title: string) =>
    ({ capable: true, title, statusBarStyle: "black-translucent" }) as const;
  if (!school) return { title: "Alumni Network", appleWebApp: appleWebApp("Alumni Network") };
  const { shortName, networkName, favicon } = schoolBranding(school);
  return {
    title: networkName,
    appleWebApp: appleWebApp(`${shortName} Alumni`),
    description: `Private professional network for verified ${shortName} alumni.`,
    ...(favicon && { icons: { icon: favicon } }),
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const school = await getSchool();
  // The school's colours as CSS variables, rendered here so pages never flash the default theme (ADR 0019).
  // data-scroll-behavior: globals.css scrolls smoothly for in-page links; Next.js 16 then also glides to the top on
  // every navigation unless told to jump.
  return (
    <html
      lang="en"
      className={inter.variable}
      data-scroll-behavior="smooth"
      style={schoolTheme(school?.branding)}
    >
      <body>
        <SchoolProvider school={school}>
          <LanguageProvider>
            {/* The one nav bar (docs/design/nav-bar.md). In the layout, it stays put while a page loads; actions
                that change what it shows revalidate the root layout. */}
            <Nav />
            <AppViewport />
            {children}
          </LanguageProvider>
        </SchoolProvider>
      </body>
    </html>
  );
}
