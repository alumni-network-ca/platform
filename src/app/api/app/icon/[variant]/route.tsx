import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { schoolBranding } from "@/lib/school";
import { appColour, ICON_VARIANTS, PLATFORM_MONOGRAM, type IconVariant } from "@/lib/pwa/manifest";
import { getSchool } from "@/lib/tenant/server";

// The installed app's icons (docs/design/install-app.md), drawn from the school's logo (or its tab icon) on a white
// tile, like the nav bar's logo tile. The root site and the console get the platform's "AN" mark. Same reason as
// the manifest for living under /api; no file extension, so proxy.ts still attaches the school.
export const dynamic = "force-dynamic";

const SIZE: Record<IconVariant, number> = { "192": 192, "512": 512, maskable: 512, apple: 180 };
/** How much of the tile the logo fills. Maskable icons are cropped to a circle of 80%: keep the logo inside it. */
const FILL: Record<IconVariant, number> = { "192": 0.78, "512": 0.78, maskable: 0.56, apple: 0.8 };

export async function GET(request: Request, { params }: { params: Promise<{ variant: string }> }) {
  const { variant } = await params;
  if (!(ICON_VARIANTS as readonly string[]).includes(variant)) notFound();
  const v = variant as IconVariant;
  const size = SIZE[v];
  const school = await getSchool();
  const branding = school && schoolBranding(school);
  const image = await inline(branding?.logo ?? branding?.favicon ?? null, request.url);
  const inner = Math.round(size * FILL[v]);

  return new ImageResponse(
    school ? (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          // A maskable icon's background shows around the cut-out: the school's colour frames the white tile.
          background: v === "maskable" ? appColour(school) : "#FFFFFF",
        }}
      >
        <div
          style={{
            width: v === "maskable" ? Math.round(size * 0.72) : "100%",
            height: v === "maskable" ? Math.round(size * 0.72) : "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#FFFFFF",
            borderRadius: v === "maskable" ? size : 0,
          }}
        >
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element -- ImageResponse draws plain <img>.
            <img src={image} width={inner} height={inner} alt="" style={{ objectFit: "contain" }} />
          ) : (
            <span style={{ fontSize: inner / 2.2, fontWeight: 800, color: appColour(school) }}>
              {monogram(branding!.shortName)}
            </span>
          )}
        </div>
      </div>
    ) : (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#4B2A8A",
          color: "#FFFFFF",
          fontSize: Math.round(size * (v === "maskable" ? 0.26 : 0.36)),
          fontWeight: 800,
          letterSpacing: "0.04em",
        }}
      >
        {PLATFORM_MONOGRAM}
      </div>
    ),
    {
      width: size,
      height: size,
      headers: { "cache-control": "public, max-age=86400", vary: "host" },
    },
  );
}

/**
 * The school's image as a data: URL. The image renderer refuses to fetch private addresses itself (localhost in
 * development), so the route reads the file from this same site and hands over its bytes. Null when it can't.
 */
async function inline(path: string | null, base: string): Promise<string | null> {
  if (!path) return null;
  try {
    const response = await fetch(new URL(path, base));
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !type.startsWith("image/")) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return `data:${type};base64,${btoa(binary)}`;
  } catch {
    return null;
  }
}

/** Up to two initials, as the nav bar's monogram. */
function monogram(name: string) {
  const words = name.split(/\s+/).filter(Boolean);
  return (words.length > 1 ? `${words[0]![0]}${words.at(-1)![0]}` : name.slice(0, 2)).toUpperCase();
}
