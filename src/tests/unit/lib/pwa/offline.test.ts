import { describe, expect, it } from "vitest";
import { offlineHtml } from "@/lib/pwa/offline";
import type { PublicSchool } from "@/lib/school";

const school = (overrides: Partial<PublicSchool> = {}) =>
  ({
    slug: "herzliah",
    name: "Herzliah High School",
    default_locale: "en",
    branding: { short_name: "Herzliah", primary_color: "#0B2159" },
    ...overrides,
  }) as unknown as PublicSchool;

describe("offlineHtml", () => {
  it("names the school's app in both languages, the school's language showing first", () => {
    const html = offlineHtml(school());
    expect(html).toContain("<title>Herzliah Alumni</title>");
    expect(html).toContain("You’re offline");
    expect(html).toContain("Vous êtes hors ligne");
    expect(html).toMatch(/<main lang="en" data-locale="en">/);
    expect(html).toMatch(/<main lang="fr" data-locale="fr" hidden>/);
    expect(offlineHtml(school({ default_locale: "fr" }))).toMatch(
      /<main lang="en" data-locale="en" hidden>/,
    );
  });

  it("uses the platform identity on the root and admin sites", () => {
    const html = offlineHtml(null);
    expect(html).toContain("<title>Alumni Network</title>");
    expect(html).toContain("#15172B");
  });

  it("escapes the school's name", () => {
    const html = offlineHtml(school({ branding: { short_name: "<b>X</b>" } }));
    expect(html).not.toContain("<b>X</b>");
    expect(html).toContain("&lt;b&gt;X&lt;/b&gt; Alumni");
  });

  it("holds no build files, so it works with no connection", () => {
    expect(offlineHtml(school())).not.toMatch(/_next\/static|<link rel="stylesheet"|<script src/);
  });
});
