/** How long before the splash's bar started that the wait is counted from, at most (ms): see SPLASH_SCRIPT. */
export const SPLASH_HEAD_START_MAX_MS = 4000;

/** How long after the bar is in the splash is put away for good (ms): its fill finishes and it fades (globals.css). */
export const SPLASH_DONE_MS = 600;

/**
 * Runs as soon as the first-load splash is parsed (components/AppSplash.tsx), before it paints, and drives its bar
 * (docs/design/nav-bar.md §2b):
 * - The bar's fill creeps forward on its own (globals.css, `app-splash-fill`): fast at first, slower and slower, never
 *   quite full. The wait started at the tap or the address, not when this page's first bytes arrived, so it starts
 *   where that time already spent puts it (a negative animation delay) instead of at empty.
 * - When the bar streams in (`[data-app-ready]`, outside React's hidden holding area), the fill runs to the end, the
 *   splash fades out (globals.css does that part, even without this script) and `data-booted` keeps it away for good:
 *   a refresh that shows the bar's Suspense fallback again must not bring it back.
 * Plain ES5 with no imports: it runs before anything else has loaded.
 */
export const SPLASH_SCRIPT = `(function () {
  try {
    var root = document.documentElement;
    var splash = document.querySelector("[data-app-splash]");
    var fill = splash && splash.querySelector("[data-app-splash-fill]");
    if (!fill || root.hasAttribute("data-booted")) return;
    var spent = Math.min(Math.max(performance.now(), 0), ${SPLASH_HEAD_START_MAX_MS});
    fill.style.animationDelay = -Math.round(spent) + "ms";
    var ready = function () {
      return document.querySelector("[data-app-ready]:not([hidden] *)");
    };
    var observer;
    var finish = function () {
      if (observer) observer.disconnect();
      var width = getComputedStyle(fill).width;
      fill.style.animation = "none";
      fill.style.width = width;
      void fill.offsetWidth;
      fill.style.transition = "width 180ms ease-out";
      fill.style.width = "100%";
      setTimeout(function () {
        root.setAttribute("data-booted", "");
      }, ${SPLASH_DONE_MS});
    };
    if (ready()) return finish();
    observer = new MutationObserver(function () {
      if (ready()) finish();
    });
    observer.observe(document, { childList: true, subtree: true });
  } catch (e) {}
})();`;
