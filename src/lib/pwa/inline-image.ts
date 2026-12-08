/**
 * The school's image as a data: URL, for the app's drawn images (icons, launch screens). The image renderer refuses
 * to fetch private addresses itself (localhost in development), so the route reads the file from this same site and
 * hands over its bytes. Null when it can't.
 */
export async function inlineImage(path: string | null, base: string): Promise<string | null> {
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
