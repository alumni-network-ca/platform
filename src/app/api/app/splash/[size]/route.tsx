import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { schoolBranding } from "@/lib/school";
import { inlineImage } from "@/lib/pwa/inline-image";
import { appColour, appNames } from "@/lib/pwa/manifest";
import { startupScreen } from "@/lib/pwa/startup";
import { getSchool } from "@/lib/tenant/server";

// The installed iPhone app's launch screen for one screen size (lib/pwa/startup.ts): the same picture as the
// first-load splash (components/AppSplash.tsx) at the screen's pixel size, so iOS shows the school's colour, logo and
// name from the tap on the icon instead of a white screen. Same reason as the manifest for living under /api.
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ size: string }> }) {
  const screen = startupScreen((await params).size);
  if (!screen) notFound();
  const { width, height, ratio } = screen;
  const px = (css: number) => Math.round(css * ratio);
  const school = await getSchool();
  const name = appNames(school).shortName;
  const logo = school ? await inlineImage(schoolBranding(school).logo, request.url) : null;

  return new ImageResponse(
    // AppSplash: a centred column, 20px apart, of an 80px logo (or first letter) and the short name. Not its bar: a
    // picture can't move, and a bar that sits still while iOS reaches the server looked stuck. The splash's bar shows
    // up already part filled for the time spent here. An empty 4px row keeps the logo and name where they will be.
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: px(20),
        background: appColour(school),
        color: "#FFFFFF",
      }}
    >
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element -- ImageResponse draws plain <img>.
        <img
          src={logo}
          width={px(80)}
          height={px(80)}
          alt=""
          style={{ objectFit: "contain", borderRadius: px(16) }}
        />
      ) : (
        <div
          style={{
            width: px(80),
            height: px(80),
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: px(16),
            background: "rgba(255,255,255,0.12)",
            fontSize: px(30),
            fontWeight: 700,
          }}
        >
          {name.slice(0, 1)}
        </div>
      )}
      <div style={{ fontSize: px(18), fontWeight: 600, letterSpacing: "-0.01em" }}>{name}</div>
      <div style={{ width: px(96), height: px(4) }} />
    </div>,
    {
      width: width * ratio,
      height: height * ratio,
      headers: { "cache-control": "public, max-age=86400", vary: "host" },
    },
  );
}
