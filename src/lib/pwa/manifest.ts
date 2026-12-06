// The web app manifest of each address (docs/design/install-app.md): every school installs as its own app, named
// and coloured from its branding (ADR 0001, ADR 0019); the root site and the console are "Alumni Network". Pure, so
// it is unit-tested; app/api/app/manifest/route.ts serves it for the school of the request.
import type { MetadataRoute } from "next";
import { schoolBranding, type PublicSchool } from "@/lib/school";
import { schoolPrimary } from "@/lib/theme";

/** The platform console's bar colour (globals.css --platform). */
export const PLATFORM_COLOUR = "#15172B";
/** The root and admin sites' icon: Alumni Network's initials, the same in every language. */
export const PLATFORM_MONOGRAM = "AN";

/** Served by app/api/app/icon/[variant]/route.tsx; no file extension, so proxy.ts still attaches the school. */
export const ICON_VARIANTS = ["192", "512", "maskable", "apple"] as const;
export type IconVariant = (typeof ICON_VARIANTS)[number];
export const iconPath = (variant: IconVariant) => `/api/app/icon/${variant}`;
export const MANIFEST_PATH = "/api/app/manifest";

/** The installed app's name: "{School} Alumni", short enough for a home screen label. */
export function appNames(school: PublicSchool | null) {
  if (!school) return { name: "Alumni Network", shortName: "Alumni" };
  const { shortName } = schoolBranding(school);
  return { name: `${shortName} Alumni`, shortName };
}

/** The colour of the app's title bar and splash screen: the school's nav bar colour, or the console's. */
export const appColour = (school: PublicSchool | null) =>
  school ? schoolPrimary(school.branding) : PLATFORM_COLOUR;

export function buildManifest(school: PublicSchool | null): MetadataRoute.Manifest {
  const { name, shortName } = appNames(school);
  const colour = appColour(school);
  return {
    // One app per address: the id resolves against this school's origin.
    id: "/",
    name,
    short_name: shortName,
    description: school
      ? `Private network for verified ${schoolBranding(school).shortName} alumni.`
      : "Private alumni networks for schools.",
    lang: school?.default_locale ?? "en",
    // "/" sends a signed-in person to their own home (app/page.tsx, homeFor()), and everyone else to sign in.
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    theme_color: colour,
    background_color: colour,
    icons: [
      { src: iconPath("192"), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: iconPath("512"), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: iconPath("maskable"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
