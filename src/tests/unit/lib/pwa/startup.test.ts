import { describe, expect, it } from "vitest";
import { STARTUP_IMAGES, startupScreen } from "@/lib/pwa/startup";

describe("iPhone launch screens", () => {
  it("names one image per screen, in device pixels, for portrait", () => {
    const iphone15 = STARTUP_IMAGES.find((image) => image.url === "/api/app/splash/1179x2556");
    expect(iphone15?.media).toBe(
      "(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
    );
  });

  it("never names two images for the same address or the same screen", () => {
    expect(new Set(STARTUP_IMAGES.map((image) => image.url)).size).toBe(STARTUP_IMAGES.length);
    expect(new Set(STARTUP_IMAGES.map((image) => image.media)).size).toBe(STARTUP_IMAGES.length);
  });

  it("draws only the sizes it names", () => {
    expect(startupScreen("1320x2868")).toMatchObject({ width: 440, height: 956, ratio: 3 });
    expect(startupScreen("828x1792")).toMatchObject({ width: 414, height: 896, ratio: 2 });
    expect(startupScreen("10000x10000")).toBeNull();
    expect(startupScreen("../icon/192")).toBeNull();
  });
});
