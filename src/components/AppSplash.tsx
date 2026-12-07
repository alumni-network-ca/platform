import { appNames } from "@/lib/pwa/manifest";
import { schoolBranding, type PublicSchool } from "@/lib/school";

/**
 * The first-load screen (docs/design/nav-bar.md §2b): the school's colour, its logo and name, shown while the nav
 * bar reads who the person is. It is the nav bar's Suspense fallback in the root layout, so it only ever shows on a
 * full page load: moving between pages keeps the bar, and the page's own skeleton (loading.tsx) shows instead.
 * Pure server markup and CSS, nothing to download first. Once the app has started it stays hidden (globals.css), even
 * if a save or refresh shows the fallback again.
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
      <span
        aria-hidden="true"
        className="app-splash-bar h-1 w-24 overflow-hidden rounded-full bg-white/20"
      />
    </div>
  );
}
