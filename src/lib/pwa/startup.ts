// The installed iPhone app's launch screens (docs/design/nav-bar.md §2b). iOS shows a plain white screen from the tap
// on the Home Screen icon until the first page paints, unless the page names an apple-touch-startup-image for the
// exact screen: one per iPhone screen size, portrait, in device pixels. iOS reads them when the app is added to the
// Home Screen, so an app added before they existed shows them only once it is added again.
// app/api/app/splash/[size]/route.tsx draws them like components/AppSplash.tsx (without its bar, which a picture
// can't move), so the launch screen hands over to the first-load splash without a jump.

/** iPhone screens in CSS pixels (portrait) and their pixel ratio. */
const SCREENS: readonly { width: number; height: number; ratio: number }[] = [
  { width: 440, height: 956, ratio: 3 }, // 16/17 Pro Max
  { width: 420, height: 912, ratio: 3 }, // Air
  { width: 402, height: 874, ratio: 3 }, // 16/17 Pro, 17
  { width: 430, height: 932, ratio: 3 }, // 14 Pro Max, 15 Plus / Pro Max, 16 Plus
  { width: 393, height: 852, ratio: 3 }, // 14 Pro, 15, 15 Pro, 16
  { width: 428, height: 926, ratio: 3 }, // 12/13 Pro Max, 14 Plus
  { width: 390, height: 844, ratio: 3 }, // 12, 13, 14, 16e
  { width: 375, height: 812, ratio: 3 }, // X, XS, 11 Pro, 12/13 mini
  { width: 414, height: 896, ratio: 3 }, // XS Max, 11 Pro Max
  { width: 414, height: 896, ratio: 2 }, // XR, 11
  { width: 414, height: 736, ratio: 3 }, // 6s/7/8 Plus
  { width: 375, height: 667, ratio: 2 }, // SE (2nd, 3rd), 6s/7/8
  { width: 320, height: 568, ratio: 2 }, // SE (1st)
];

export type StartupImage = {
  url: string;
  media: string;
  width: number;
  height: number;
  ratio: number;
};

/** The image's address: /api/app/splash/{px width}x{px height}. No file extension, so proxy.ts attaches the school. */
export const startupPath = (pxWidth: number, pxHeight: number) =>
  `/api/app/splash/${pxWidth}x${pxHeight}`;

export const STARTUP_IMAGES: readonly StartupImage[] = SCREENS.map(({ width, height, ratio }) => ({
  url: startupPath(width * ratio, height * ratio),
  media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
  width,
  height,
  ratio,
}));

/** The screen a /api/app/splash/{size} address draws, or null for any size not in the list. */
export function startupScreen(size: string): StartupImage | null {
  return STARTUP_IMAGES.find((image) => image.url === `/api/app/splash/${size}`) ?? null;
}
