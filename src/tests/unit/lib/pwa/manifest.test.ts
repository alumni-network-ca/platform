import { describe, expect, it } from "vitest";
import type { PublicSchool } from "@/lib/school";
import { appColour, appNames, buildManifest, iconPath, PLATFORM_COLOUR } from "@/lib/pwa/manifest";
import { DEFAULT_PRIMARY, schoolPrimary } from "@/lib/theme";

const school = (
  branding: PublicSchool["branding"],
  extra: Partial<PublicSchool> = {},
): PublicSchool =>
  ({
    id: "00000000-0000-0000-0000-000000000001",
    name: "École Maïmonide",
    slug: "maimonide",
    default_locale: "fr",
    branding,
    ...extra,
  }) as PublicSchool;

describe("buildManifest", () => {
  it("a school installs as its own app, named and coloured from its branding", () => {
    const branded = school({ short_name: "Maïmonide", primary_color: "#1A5E9A" });
    const manifest = buildManifest(branded);
    expect(manifest).toMatchObject({
      id: "/",
      name: "Maïmonide Alumni",
      short_name: "Maïmonide",
      lang: "fr",
      start_url: "/",
      scope: "/",
      display: "standalone",
      theme_color: schoolPrimary(branded.branding),
      background_color: schoolPrimary(branded.branding),
    });
    expect(manifest.icons).toEqual([
      { src: iconPath("192"), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: iconPath("512"), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: iconPath("maskable"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ]);
  });

  it("falls back to the school's name and the default colour", () => {
    const plain = school({}, { name: "Herzliah High School", default_locale: "en" });
    expect(appNames(plain)).toEqual({
      name: "Herzliah High School Alumni",
      shortName: "Herzliah High School",
    });
    expect(buildManifest(plain).theme_color).toBe(DEFAULT_PRIMARY);
    expect(buildManifest(school(null)).name).toBe("École Maïmonide Alumni");
  });

  it("the root site and the console are Alumni Network", () => {
    expect(buildManifest(null)).toMatchObject({
      name: "Alumni Network",
      short_name: "Alumni",
      theme_color: PLATFORM_COLOUR,
      lang: "en",
    });
    expect(appColour(null)).toBe(PLATFORM_COLOUR);
  });

  it("icon paths carry no file extension, so proxy.ts still resolves the school", () => {
    for (const icon of buildManifest(null).icons ?? []) expect(icon.src).not.toMatch(/\.\w+$/);
  });
});
