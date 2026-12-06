// The page the service worker shows when the app opens with no connection (public/sw.js, ADR 0024). One
// self-contained HTML page per address: no build files, no personal data, so it is safe to keep on a shared phone.
// It carries both languages and shows the one the person chose (the language cookie or local storage), else the
// school's. Pure, so it is unit-tested; app/api/app/offline/route.ts serves it.
import { LANGUAGE_COOKIE } from "@/config/language";
import { escapeHtml } from "@/lib/html";
import { format, translations, type Locale } from "@/lib/i18n";
import type { PublicSchool } from "@/lib/school";
import { appColour, appNames, iconPath } from "./manifest";

const LOCALES: Locale[] = ["en", "fr"];

export function offlineHtml(school: PublicSchool | null): string {
  const { name } = appNames(school);
  const colour = appColour(school);
  const fallback: Locale = school?.default_locale === "fr" ? "fr" : "en";
  const block = (locale: Locale) => {
    const t = translations[locale].offline;
    return `<main lang="${locale}" data-locale="${locale}"${locale === fallback ? "" : " hidden"}>
      <img src="${iconPath("192")}" alt="" width="72" height="72">
      <h1>${escapeHtml(t.title)}</h1>
      <p>${escapeHtml(format(t.body, { app: name }))}</p>
      <button type="button" onclick="location.reload()">${escapeHtml(t.retry)}</button>
    </main>`;
  };
  // The chosen language, read the way LanguageProvider stores it; reload as soon as the connection is back.
  const script = `(function () {
    var key = ${JSON.stringify(LANGUAGE_COOKIE)};
    var chosen = null;
    try { chosen = localStorage.getItem(key); } catch (e) {}
    if (!chosen) { var m = document.cookie.match(new RegExp("(?:^|; )" + key + "=([^;]*)")); chosen = m && m[1]; }
    if (chosen === "en" || chosen === "fr") {
      document.documentElement.lang = chosen;
      document.querySelectorAll("main[data-locale]").forEach(function (el) { el.hidden = el.dataset.locale !== chosen; });
    }
    addEventListener("online", function () { location.reload(); });
  })();`;
  return `<!doctype html>
<html lang="${fallback}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="${escapeHtml(colour)}">
<title>${escapeHtml(name)}</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 24px;
    padding-top: max(24px, env(safe-area-inset-top)); padding-bottom: max(24px, env(safe-area-inset-bottom));
    font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: #F6F6F8; color: #1B1D2E; }
  main { max-width: 360px; text-align: center; }
  main[hidden] { display: none; }
  img { border-radius: 18px; box-shadow: 0 4px 16px rgb(0 0 0 / 0.12); }
  h1 { margin: 20px 0 8px; font-size: 1.5rem; color: ${escapeHtml(colour)}; }
  p { margin: 0 0 24px; line-height: 1.5; color: #4A4D63; }
  button { font: inherit; font-weight: 600; min-height: 44px; padding: 10px 24px; border: 0; border-radius: 10px;
    background: ${escapeHtml(colour)}; color: #fff; cursor: pointer; }
  button:focus-visible { outline: 3px solid ${escapeHtml(colour)}; outline-offset: 3px; }
</style>
</head>
<body>
${LOCALES.map(block).join("\n")}
<script>${script}</script>
</body>
</html>`;
}
