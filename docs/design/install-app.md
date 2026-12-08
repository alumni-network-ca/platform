# Installing the app — design spec

The platform installs as a home-screen app (a PWA) per school. There is no frame for this on the Alumni Full
Flow canvas: this spec is the source of truth until the canvas gets one. It reuses the canvas's card, button
and sheet styles (`ui-foundation.md`). Copy below is English; every string has an FR entry in
`src/lib/i18n.ts` (`install` section).

## 1. One app per address

| Address | App name | Short name | Colour | Icon |
|---|---|---|---|---|
| A school (`herzliah.…`) | "{School short name} Alumni" | "{School short name}" | school primary (`schoolPrimary`, ADR 0019) | the school logo (or favicon) on a white tile; monogram if neither |
| Root and admin sites | "Alumni Network" | "Alumni" | `#15172B` | "AN" monogram |

- Served at `/api/app/manifest` and `/api/app/icon/{192,512,maskable,apple}` (no file extension: the proxy
  skips image paths, so `.png` URLs would not reach the per-school handler).
- `start_url` and `scope` are `/`: the proxy sends each person to their own home (`homeFor()`).
- `display: standalone`. Theme and background colour are the school colour, so the splash screen and status
  bar match the top bar.
- Maskable icon: the logo on a white circle (72 %) on the school colour, so Android's mask never crops it.
- Apple touch icon is 180 × 180. `appleWebApp` is capable, with a black-translucent status bar (the top bar runs
  under it, see `nav-bar.md` §2a, full screen). `apple-mobile-web-app-capable` is written too: Next writes only
  `mobile-web-app-capable`.
- iPhone launch screens: one `apple-touch-startup-image` per screen size, the school's splash
  (`nav-bar.md` §2b), at `/api/app/splash/{px width}x{px height}`.

## 2. Who is offered the app

- Everyone: guests, applicants, invitees and members alike, on every page. Never the platform admin console.
- Phones and tablets only for the card (§3). Desktop browsers get only the menu item (§4).
- Never when already running as the installed app (`display-mode: standalone` or `navigator.standalone`).
- Never when the browser cannot install at all (desktop Firefox, for example): the menu item is hidden too.

## 3. The install card

A small card above the tab bar (above the bottom edge when there is no tab bar; bottom right on wide screens).

- **Title:** "Get the {app} app". **Body:** "Open the network from your Home Screen, full screen, like any
  other app."
- **Buttons:** "Install" when the browser offers its own install prompt (Chrome, Edge, Samsung on Android),
  otherwise "Show me how". Then "Not now" and a close ×.
- **When:** once per browser session, on whatever page the person opens first, and on every page after it
  until they act on it.
- **Not now / ×, Install or Show me how:** no card for the rest of that browser session. The next session shows
  it again; the menu item stays.
- Remembered in the browser session (`sessionStorage` key `alumni.install.dismissed`), not on the account.

## 4. Account menu item

"Install the app" in the account menu, after Language, for alumni and staff. It opens the steps sheet (§5)
directly. **New:** the canvas's account menu has no such item.

## 5. The steps sheet

A bottom sheet on phones (a dialog on wide screens): "Add {app} to your Home Screen", then numbered steps for
the person's own browser, with the browser's real icons inline (Share, More, Menu).

| Browser | Steps |
|---|---|
| Safari, iOS 26+ | Share (or ••• then Share) → Add to Home Screen (or Edit Actions to add it) → keep "Open as Web App" on → Add |
| Safari, iOS 16–18 | Share → Add to Home Screen → Add |
| Chrome on iOS | Share in the address bar → Add to Home Screen → Add |
| Edge, Firefox on iOS | menu → Share → Add to Home Screen → Add |
| In-app browsers on iOS (Gmail, Instagram…) | Copy link, open in Safari |
| Chrome on Android | ⋮ → Add to Home screen / Install app → Install |
| Samsung Internet | ☰ → Add page to → Home screen → Add |
| Firefox on Android | menu → Install → Add |
| Other Android browsers and in-app browsers | Copy link, open in Chrome |
| Safari on macOS 14+ | File → Add to Dock → Add |
| A browser with its own install prompt | Install, then confirm |

- On every iPhone variant, a note: "The app keeps its own sign-in: the first time you open it, sign in once
  more." (An installed iPhone app does not share Safari's cookies.)
- "Copy link" for the open-in-another-browser cases; "Link copied" once done.
- The browser is detected from the user agent in `src/lib/pwa/install.ts`, which is unit-tested with real user
  agents for every row above. Steps were checked against Apple, Google and Mozilla help pages on 2026-12-06;
  the Samsung path is best knowledge and should be checked on a real phone.

## 6. Differences from the brief and the canvas

- The canvas has no install card or sheet; layout follows the canvas's card and sheet styles.
- "Install the app" in the account menu is new.
- The card shows to everyone, once every browser session, until the app is installed (changed 2026-12-07 at
  the product owner's request; it used to wait for 3 visit days and snooze 30 days after "Not now").
