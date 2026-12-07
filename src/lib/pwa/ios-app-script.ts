/**
 * Runs in <head> before the first paint (app/layout.tsx): on an installed iPhone app it marks <html data-ios-app>
 * and sets --app-screen-h, so the tab bar and the floating cards are placed from the screen's height from the very
 * first frame (globals.css). Without it they sat where iOS's short window put them, until the app's scripts started.
 * The same rule as appScreenHeight() in components/AppViewport.tsx, which keeps it right after rotations and
 * returns to the app. Plain ES5 with no imports: it runs before anything else has loaded.
 */
export const IOS_APP_SCRIPT = `(function () {
  try {
    var n = navigator;
    var ios = /iPad|iPhone|iPod/.test(n.userAgent) || (n.platform === "MacIntel" && n.maxTouchPoints > 1);
    var standalone = matchMedia("(display-mode: standalone)").matches || n.standalone === true;
    if (!ios || !standalone) return;
    var w = screen.width, h = screen.height;
    var portrait = matchMedia("(orientation: portrait)").matches;
    var root = document.documentElement;
    root.style.setProperty("--app-screen-h", (portrait ? Math.max(w, h) : Math.min(w, h)) + "px");
    root.setAttribute("data-ios-app", "");
  } catch (e) {}
})();`;
