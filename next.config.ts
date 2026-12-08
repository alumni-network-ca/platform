import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// The app lives in src/. Next silently ignores src/app when an app/ or pages/ folder exists at the root, which a
// checkout from before the move can keep if it holds untracked files: fail loudly instead of serving nothing.
for (const folder of ["app", "pages"]) {
  if (existsSync(path.join(process.cwd(), folder))) {
    throw new Error(
      `Remove the root ${folder}/ folder: the app lives in src/ and Next would ignore src/app.`,
    );
  }
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    authInterrupts: true,
    // Switching back to a tab seen in the last minute shows it at once from the router's in-memory cache
    // (docs/design/nav-bar.md §2a). Memory only: a reload or sign-out (a full page load) empties it, and nothing
    // is written to disk, so the service worker rule (ADR 0024: never store private pages) still holds. Server
    // actions that change data revalidate, which empties it too.
    //
    // The nav and tab bars prefetch their pages in full (`prefetch` on their links), data included, so tapping one
    // shows it at once. Such a prefetch is kept for `static` seconds, then fetched again while its link is on screen:
    // a minute, like a page seen, so what a tab shows at once is never more than a minute old. Memory only as well.
    staleTimes: { dynamic: 60, static: 60 },
  },
  async headers() {
    return [
      {
        // The service worker (ADR 0024): always checked for a new version, and only allowed to load itself.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};
export default nextConfig;
