import { buildManifest } from "@/lib/pwa/manifest";
import { getSchool } from "@/lib/tenant/server";

// The web app manifest of this address (lib/pwa/manifest.ts). A route under /api, because proxy.ts rewrites the
// root site's and the console's other paths into their folders, where a manifest.ts would not be found.
export const dynamic = "force-dynamic";

export async function GET() {
  return new Response(JSON.stringify(buildManifest(await getSchool())), {
    headers: {
      "content-type": "application/manifest+json; charset=utf-8",
      // Branding changes rarely; an hour keeps the name and colours fresh enough without refetching on every load.
      "cache-control": "public, max-age=3600",
      // Every school is its own origin, so a shared cache must not mix them up.
      vary: "host",
    },
  });
}
