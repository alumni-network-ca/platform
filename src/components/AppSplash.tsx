import { appNames } from "@/lib/pwa/manifest";
import { SPLASH_SCRIPT } from "@/lib/pwa/splash-script";
import { schoolBranding, type PublicSchool } from "@/lib/school";

/**
 * The first-load screen (docs/design/nav-bar.md §2b): the school's colour, its logo and name and a filling bar, shown
 * while the nav bar reads who the person is. It sits in the root layout ahead of the bar, so it goes out with the
 * page's first bytes; when the bar streams in (`AppReady`, inside the bar's Suspense boundary) its bar runs to the
 * end and it fades away (globals.css). Moving between pages keeps the bar, and the page's own skeleton
 * (loading.tsx) shows instead. Pure server markup, CSS and one inline script, nothing to download first.
 */
export function AppSplash({ school }: { school: PublicSchool | null }) {
  const logo = school ? schoolBranding(school).logo : null;
  const name = appNames(school).shortName;
  return (
    <div
      // Silent for screen readers: the page's own skeleton announces "Loading…"; two would say it twice.
      aria-hidden="true"
      data-app-splash
      className="fixed inset-0 z-[150] flex flex-col items-center justify-center gap-5 bg-brand text-brand-foreground"
    >
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element -- a small same-site file, painted before any script
        <img src={logo} alt="" className="app-splash-pulse size-20 rounded-2xl object-contain" />
      ) : (
        <span
          aria-hidden="true"
          className="app-splash-pulse grid size-20 place-items-center rounded-2xl bg-white/12 text-3xl font-bold"
        >
          {name.slice(0, 1)}
        </span>
      )}
      <span className="text-lg font-semibold tracking-tight">{name}</span>
      <span className="app-splash-bar h-1 w-24 overflow-hidden rounded-full bg-white/20">
        <span
          data-app-splash-fill
          // The splash script sets its delay and, at the end, its width before React starts.
          suppressHydrationWarning
          className="app-splash-fill block h-full rounded-full bg-current"
        />
      </span>
      {/* Right after the bar, before it first paints: it starts the bar where the time already waited puts it. */}
      <script dangerouslySetInnerHTML={{ __html: SPLASH_SCRIPT }} />
    </div>
  );
}

/**
 * Rendered with the nav bar, inside its Suspense boundary: its arrival on the page tells the splash the bar is in.
 * Empty and never `hidden` itself (the splash looks for it outside React's hidden holding area).
 */
export function AppReady() {
  return <span data-app-ready aria-hidden="true" />;
}
