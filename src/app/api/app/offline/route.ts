import { offlineHtml } from "@/lib/pwa/offline";
import { getSchool } from "@/lib/tenant/server";

// The offline page of this address (lib/pwa/offline.ts). The service worker stores it when it installs and shows it
// when a page can't load (public/sw.js, ADR 0024). Under /api so proxy.ts serves it on every site unchanged.
export const dynamic = "force-dynamic";

export async function GET() {
  return new Response(offlineHtml(await getSchool()), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=3600",
      vary: "host",
    },
  });
}
