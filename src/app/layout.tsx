import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import { AppReady, AppSplash } from "@/components/AppSplash";
import { AppViewport } from "@/components/AppViewport";
import { ServiceWorker } from "@/components/ServiceWorker";
import { LanguageProvider } from "@/components/LanguageProvider";
import { Nav } from "@/components/Nav";
import { PagesOnDevice } from "@/components/PagesOnDevice";
import { SchoolProvider } from "@/components/SchoolProvider";
import { schoolBranding } from "@/lib/school";
import { getSchool } from "@/lib/tenant/server";
import { IOS_APP_SCRIPT } from "@/lib/pwa/ios-app-script";
import { appColour, appNames, iconPath, MANIFEST_PATH } from "@/lib/pwa/manifest";
import { STARTUP_IMAGES } from "@/lib/pwa/startup";
import { schoolTheme } from "@/lib/theme";

// The design's typeface, served from our own domain (no request to Google from the browser). It sets
// --font-inter, which globals.css reads; the fallback is Arial sized to Inter's metrics, so text doesn't jump
// while the font loads.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

// The page runs edge to edge, under the status bar and the home indicator; bars pad themselves with the safe-area
// insets (docs/design/nav-bar.md §2a). Zoom stays allowed (WCAG 1.4.4).
// themeColor tints the browser's and the installed app's title bar with the school's nav bar colour.
export async function generateViewport(): Promise<Viewport> {
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: appColour(await getSchool()),
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const school = await getSchool();
  // Added to an iPhone's Home Screen, the site opens as its own app, the top bar's colour behind the status bar.
  // Each school installs as its own app (docs/design/install-app.md): its manifest and Home Screen icon.
  // Its launch screen is the school's splash, not a white screen (lib/pwa/startup.ts). Next writes `capable` as
  // mobile-web-app-capable only; older iOS needs the apple- name for the launch screens and the status bar style.
  const app = {
    manifest: MANIFEST_PATH,
    appleWebApp: {
      capable: true,
      title: appNames(school).name,
      statusBarStyle: "black-translucent",
      startupImage: STARTUP_IMAGES.map(({ url, media }) => ({ url, media })),
    },
    other: { "apple-mobile-web-app-capable": "yes" },
  } as const;
  const apple = { url: iconPath("apple"), sizes: "180x180", type: "image/png" };
  if (!school) return { title: "Alumni Network", ...app, icons: { apple } };
  const { shortName, networkName, favicon } = schoolBranding(school);
  return {
    title: networkName,
    ...app,
    description: `Private professional network for verified ${shortName} alumni.`,
    icons: { ...(favicon && { icon: favicon }), apple },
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
      // The head script below adds data-ios-app and --app-screen-h on an installed iPhone before React starts.
      suppressHydrationWarning
    >
      <head>
        {/* Before the first paint: the installed iPhone app's bars placed from the screen (lib/pwa/ios-app-script.ts). */}
        <script dangerouslySetInnerHTML={{ __html: IOS_APP_SCRIPT }} />
      </head>
      <body>
        <SchoolProvider school={school}>
          <LanguageProvider>
            {/* The one nav bar (docs/design/nav-bar.md). In the layout, it stays put while a page loads; actions
                that change what it shows revalidate the root layout. While it reads who the person is on a full
                page load, the school's splash screen covers the page from its first bytes, and goes once the bar
                (with AppReady) is in (components/AppSplash.tsx). */}
            <AppSplash school={school} />
            <Suspense>
              <Nav />
              <AppReady />
            </Suspense>
            <AppViewport />
            <ServiceWorker />
            {/* Whose last-seen tabs this phone keeps (ADR 0027); it reads the session, so it streams in after. */}
            <Suspense>
              <PagesOnDevice />
            </Suspense>
            {children}
          </LanguageProvider>
        </SchoolProvider>
      </body>
    </html>
  );
}
