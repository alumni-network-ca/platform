// What the nav bar shows each person at the current address (docs/design/nav-bar.md). Pure, so every role is
// unit-tested; components/Nav.tsx reads the inputs on the server and components/NavBar.tsx draws the result.
// Links into this school's pages go through canOpen(), so the bar never offers a page the guards refuse.
import type { Enums } from "@/lib/database";
import { format, type Locale, type translations } from "@/lib/i18n";
import { adminUrl, schoolUrl, type Origin } from "@/lib/tenant/address";
import {
  canOpen,
  hasActiveProfile,
  homeFor,
  isActiveMember,
  isStaff,
  type AccountState,
} from "./home";

export type NavRole =
  "guest" | "applicant" | "invitee" | "alumnus" | "reviewer" | "school_admin" | "platform_admin";
export type ChipKind = "count" | "info" | "good" | "warn" | "soon";
export type StatusTone = "good" | "warn" | "neutral" | "platform";

export type NavLink = {
  key: string;
  label: string;
  href: string;
  /** Paths under which the link shows as the current page. */
  activeOn: string[];
  badge?: { count: number; label: string };
};

/** A tab of the phone tab bar (docs/design/nav-bar.md §2a). */
export type NavTab = NavLink & {
  icon: "home" | "directory" | "posts" | "school" | "admin" | "me";
  /** The label the current tab shows; `label` stays its accessible name and starts with it. */
  short: string;
};

export type NavItem = {
  key: string;
  label: string;
  /** A page, a mailto: address, or "#" while the page is not built (a TODO names its backlog key). */
  href?: string;
  /** An item that acts in the browser instead of opening a page. */
  /** install: the install steps for this device (docs/design/install-app.md); hidden where it can't install. */
  action?: "language" | "signOut" | "install";
  chip?: { text: string; kind: ChipKind };
  danger?: boolean;
  /** The page is not built yet ("#"): shown with a "Coming soon" chip, and choosing it does nothing. */
  soon?: boolean;
};

export type NavSection = { key: string; title?: string; items: NavItem[] };

export type NavAccount = {
  name: string;
  email: string;
  initials: string;
  avatar: "alumni" | "staff" | "platform";
  status: { text: string; tone: StatusTone };
  buttonLabel: string;
  menuLabel: string;
  sections: NavSection[];
};

export type NavModel = {
  role: NavRole;
  theme: "school" | "platform";
  label: string;
  brand: { name: string; tagline: string; href: string; logo: string | null; monogram: string };
  links: NavLink[];
  /** The phone tab bar: the alumni links plus Me; empty for every other role (nav-bar.md §2a). */
  tabs: NavTab[];
  pill: { role: "reviewer" | "school_admin" | "platform_admin"; label: string } | null;
  /** The signed-in person's menu; null for a signed-out visitor. */
  account: NavAccount | null;
  /** Shown to signed-out visitors only. */
  signIn: { href: string; label: string } | null;
  /** Public account creation at this school; never shown on the platform console. */
  join: { href: string; label: string } | null;
  language: { switchTo: Locale; code: string; name: string };
  /** Where signing out lands. */
  signOutTo: string;
  /** The notifications bell (ADR 0025): members of this school only. */
  bell: { href: string; unread: number; label: string } | null;
  /** Messages (ADR 0026): members of a school that turned messages on. */
  messages: { href: string; unread: number; label: string } | null;
};

export type NavStrings = (typeof translations)[Locale]["nav"];

export type NavInput = {
  t: NavStrings;
  locale: Locale;
  origin: Origin;
  now: Date;
  /** The school of this address; null on the root domain. */
  school: {
    name: string;
    slug: string;
    shortName: string;
    logo: string | null;
    /** The alumni office's address, when the person may read it. */
    replyTo: string | null;
  } | null;
  /** The signed-in person; name is null when no profile or request gives one. */
  user: { name: string | null; email: string; twoFactor: boolean } | null;
  /** Their state at this school (school addresses only). */
  state: AccountState | null;
  /** Their own profile at this school, when they have one. */
  profile?: { gradYear: number; visibility: Enums<"profile_visibility"> } | null;
  /** The permissions of their staff role at this school (role_permissions). */
  permissions?: string[];
  pendingRequests?: number;
  /** The school filled in its School page (SCH-03): the alumni nav links to it. */
  schoolPage?: boolean;
  /** Only for a platform admin: on the root domain, or on a school's address. */
  platform?: {
    /** An open support grant at this school (school addresses only). */
    grantHere: boolean;
    schools: { name: string; slug: string; grantEndsAt: string | null }[];
    activeGrants: number;
  } | null;
  /** An open staff invitation here for the person's email (my_staff_invitation). */
  invitation?: { role: Enums<"member_role"> } | null;
  /** The school has at least one live post (POST-03): only then is there a School posts page to link to. */
  hasPosts?: boolean;
  /** Unread notifications here (ADR 0025); undefined for anyone who is not an active member. */
  unread?: number;
  /** Conversations with unread messages (ADR 0026); undefined when messages are off or for non-members. */
  messages?: number;
};

/** The person's nav role at this address (docs/design/nav-bar.md §1). */
export function navRole({ school, user, state, platform, invitation }: NavInput): NavRole {
  if (!user) return "guest";
  // On the root domain only the console has a role; anyone else signed in there has none.
  if (!school) return platform ? "platform_admin" : "guest";
  // With a support grant the bar says so, whatever else the person is here (ADR 0005).
  if (platform?.grantHere) return "platform_admin";
  if (!state) return "applicant";
  if (isStaff(state)) return state.membership!.role === "reviewer" ? "reviewer" : "school_admin";
  if (hasActiveProfile(state)) return "alumnus";
  // Invited to the staff, with no membership or alumni request here yet (docs/design/staff-invite.md §4).
  if (invitation && !isActiveMember(state) && !state.request) return "invitee";
  return "applicant";
}

const initialsOf = (name: string) => {
  const words = name.split(/[\s.@_-]+/).filter(Boolean);
  const letters =
    words.length > 1 ? `${words[0]!.charAt(0)}${words.at(-1)!.charAt(0)}` : name.slice(0, 2);
  return letters.toUpperCase();
};

export function navModel(input: NavInput): NavModel {
  const { t, school, user, state, origin } = input;
  const role = navRole(input);
  const platformTheme = role === "platform_admin" || !school;
  // Console pages live on admin.<root>: relative there, absolute from a school's address.
  const consoleUrl = (path: string) => (school ? adminUrl(origin, path) : path);
  const opens = (href: string) => !state || !href.startsWith("/") || canOpen(state, href);
  const item = (key: keyof NavStrings, href: string, extra: Partial<NavItem> = {}): NavItem => ({
    key,
    label: t[key],
    href,
    ...extra,
    // A "#" placeholder says so instead of any chip it would carry once built.
    ...(href === "#" && { soon: true, chip: { text: t.comingSoon, kind: "soon" } }),
  });
  const keep = (items: (NavItem | false | null | undefined)[]) =>
    items.filter((i): i is NavItem => !!i && (!i.href || opens(i.href)));
  const section = (
    key: string,
    items: (NavItem | false | null | undefined)[],
    title?: string,
  ): NavSection => ({ key, title, items: keep(items) });
  const language: NavItem = {
    key: "language",
    label: t.language,
    action: "language",
    chip: { text: t.languages, kind: "info" },
  };
  // Members only: an applicant or a visitor has nothing to open in the app yet.
  const installApp: NavItem = { key: "installApp", label: t.installApp, action: "install" };
  const contact = school?.replyTo ? item("contactOffice", `mailto:${school.replyTo}`) : null;
  // TODO(PUB-02): the privacy policy and terms pages.
  const privacy = item("privacyAndTerms", "#");

  const brand = platformTheme
    ? {
        name: t.platformName,
        tagline: t.platformTagline,
        href: role === "platform_admin" ? consoleUrl("/") : "/",
        logo: null,
        monogram: "AN",
      }
    : {
        name: format(t.networkName, { school: school!.shortName }),
        tagline: t.schoolTagline,
        href: state ? homeFor(state) : "/",
        logo: school!.logo,
        monogram: initialsOf(school!.shortName),
      };

  let links: NavLink[] = [];
  let sections: NavSection[] = [];
  let status: NavAccount["status"] = { text: school?.name ?? t.noConsoleAccess, tone: "neutral" };

  if (role === "alumnus" && state) {
    const home = homeFor(state);
    links = [
      // The alumni home page once onboarding is done (DIR-06); until then, onboarding.
      { key: "home", label: t.home, href: home, activeOn: [home] },
      {
        key: "directory",
        label: t.directory,
        href: "/directory",
        activeOn: ["/directory", "/profile"],
      },
      ...(input.hasPosts
        ? [{ key: "posts", label: t.posts, href: "/posts", activeOn: ["/posts"] }]
        : []),
      ...(input.schoolPage
        ? [{ key: "school", label: t.school, href: "/school", activeOn: ["/school"] }]
        : []),
    ];
    if (input.profile) {
      status = { text: format(t.classOf, { year: input.profile.gradYear }), tone: "good" };
    }
    const visibility = input.profile?.visibility;
    sections = [
      section("profile", [
        item("myProfile", "/me"),
        item("editProfile", state.profile?.onboardingComplete ? "/me/edit/about" : "/onboarding"),
        item("whoCanSeeMe", "/me/visibility", {
          chip: visibility && {
            text: visibility === "members" ? t.visibleToMembers : t.hidden,
            kind: visibility === "members" ? "good" : "info",
          },
        }),
      ]),
      section(
        "account",
        [
          item("emailAndSignIn", "/account/email"),
          // Where notifications are set up, not only behind the bell (notifications.md §3).
          item("notifications", "/notifications/settings"),
          language,
          installApp,
          // The download is a POST from the "Your data" box on /me (each export is audited).
          item("downloadMyData", "/me#your-data"),
        ],
        t.accountSection,
      ),
      // A chat with the school inbox while the school has messages on; email otherwise.
      section("help", [
        input.messages !== undefined ? item("contactOffice", "/messages/school") : contact,
        privacy,
      ]),
    ];
  }

  if (role === "applicant" && state && school) {
    const home = homeFor(state);
    const first: Record<string, [NavItem | null, NavAccount["status"]]> = {
      "/account/pending": [
        item("myRequest", home, { chip: { text: t.pending, kind: "warn" } }),
        { text: format(t.requestPending, { school: school.shortName }), tone: "warn" },
      ],
      "/account/needs-info": [
        item("myRequest", home, { chip: { text: t.needsInfo, kind: "warn" } }),
        { text: format(t.requestNeedsInfo, { school: school.shortName }), tone: "warn" },
      ],
      "/account/rejected": [
        item("myRequest", home, { chip: { text: t.declined, kind: "info" } }),
        { text: format(t.requestDeclined, { school: school.shortName }), tone: "neutral" },
      ],
      "/account/suspended": [
        item("myAccount", home, { chip: { text: t.suspended, kind: "warn" } }),
        { text: format(t.accessSuspended, { school: school.shortName }), tone: "warn" },
      ],
      "/account/platform": [
        item("supportAccessHere", home, { chip: { text: t.needsGrant, kind: "info" } }),
        { text: format(t.noAccessHere, { school: school.shortName }), tone: "platform" },
      ],
    };
    const [stateItem, stateStatus] = first[home] ?? [
      null,
      { text: format(t.notAMember, { school: school.shortName }), tone: "neutral" },
    ];
    status = stateStatus;
    const open = state.request === "pending" || state.request === "needs_info";
    sections = [
      section("request", [
        stateItem,
        open ? item("editRequest", "/join/edit") : item("requestAccess", "/join"),
      ]),
      section("account", [language], t.accountSection),
      section("help", [
        contact,
        // TODO(ONB-06): the confirmation step on the request page, calling withdraw_access_request.
        open && item("withdrawRequest", "#", { danger: true }),
      ]),
    ];
  }

  if (role === "invitee" && input.invitation) {
    // /staff/accept without the link finds the invitation by the account's email (ADR 0016).
    const invitedAs = input.invitation.role === "reviewer" ? t.reviewer : t.schoolAdmin;
    status = { text: format(t.staffInvitation, { role: invitedAs }), tone: "warn" };
    sections = [
      section("invitation", [
        item("finishStaffSetup", "/staff/accept", { chip: { text: invitedAs, kind: "info" } }),
      ]),
      section("account", [language], t.accountSection),
    ];
  }

  if ((role === "reviewer" || role === "school_admin") && state && school) {
    const can = new Set(input.permissions ?? []);
    const pending = can.has("requests.read") ? (input.pendingRequests ?? 0) : 0;
    const alsoAlumnus = isStaff(state) && hasActiveProfile(state);
    links = [
      {
        key: "admin",
        label: t.admin,
        href: "/admin",
        activeOn: ["/admin"],
        badge: pending
          ? { count: pending, label: format(t.pendingBadge, { count: pending }) }
          : undefined,
      },
      {
        key: "directory",
        label: t.directory,
        href: "/directory",
        activeOn: ["/directory", "/profile"],
      },
    ];
    status = {
      text:
        alsoAlumnus && input.profile
          ? format(t.schoolAndClass, { school: school.name, year: input.profile.gradYear })
          : school.name,
      tone: "neutral",
    };
    // Each admin page shows only with the permission it needs (ADR 0005, role_permissions).
    sections = [
      section(
        "admin",
        [
          item("dashboard", "/admin"),
          can.has("requests.read") &&
            item("approvals", "/admin/approvals", {
              chip: pending ? { text: String(pending), kind: "count" } : undefined,
            }),
          can.has("records.read") &&
            item("alumni", "/admin/alumni", {
              chip: can.has("records.edit") ? undefined : { text: t.readOnly, kind: "info" },
            }),
          can.has("posts.manage") && item("schoolPosts", "/admin/posts"),
          can.has("staff.manage") && item("staff", "/admin/staff"),
          can.has("settings.manage") && item("schoolPage", "/admin/school-page"),
          can.has("settings.manage") && item("schoolSettings", "/admin/settings"),
          can.has("audit.read") && item("auditLog", "/admin/audit"),
        ],
        t.adminSection,
      ),
      alsoAlumnus &&
        section(
          "alsoAlumnus",
          [
            item("alumniHome", "/home"),
            item("myAlumniProfile", "/me"),
            item("browseAsAlumnus", "/directory"),
            input.hasPosts && item("posts", "/posts"),
          ],
          t.alsoAlumnusSection,
        ),
      section(
        "account",
        [
          // TODO(FND-11): the two-factor page; until then the sign-in settings.
          item("twoFactor", "/account/email", {
            chip: user?.twoFactor ? { text: t.on, kind: "good" } : undefined,
          }),
          item("notifications", "/notifications/settings"),
          language,
          installApp,
        ],
        t.accountSection,
      ),
    ].filter((s): s is NavSection => !!s);
  }

  if (role === "platform_admin" && input.platform) {
    const { schools, activeGrants } = input.platform;
    links = [
      {
        key: "schools",
        label: t.schools,
        href: consoleUrl("/"),
        activeOn: school ? [] : ["/", "/schools"],
      },
      {
        key: "support",
        label: t.support,
        href: consoleUrl("/support"),
        activeOn: school ? [] : ["/support"],
        badge: activeGrants
          ? { count: activeGrants, label: format(t.activeBadge, { count: activeGrants }) }
          : undefined,
      },
      // TODO(SA-04): /health.
      { key: "health", label: t.health, href: "#", activeOn: [] },
    ];
    status = { text: t.allSchools, tone: "platform" };
    const timeLeft = (end: string) => {
      const minutes = Math.max(1, Math.ceil((Date.parse(end) - input.now.getTime()) / 60_000));
      return minutes >= 60
        ? format(t.hours, { count: Math.floor(minutes / 60) })
        : format(t.minutes, { count: minutes });
    };
    sections = [
      section(
        "console",
        [
          item("schools", consoleUrl("/"), {
            chip: { text: String(schools.length), kind: "info" },
          }),
          item("supportAccess", consoleUrl("/support"), {
            chip: activeGrants
              ? { text: format(t.activeBadge, { count: activeGrants }), kind: "warn" }
              : undefined,
          }),
          // TODO(SA-04): /health, with a chip counting its alerts.
          item("platformHealth", "#"),
        ],
        t.consoleSection,
      ),
      section(
        "openSchool",
        schools.map(({ name, slug, grantEndsAt }) => ({
          key: `school:${slug}`,
          label: name,
          ...(grantEndsAt
            ? {
                href: schoolUrl(origin, slug),
                chip: {
                  text: format(t.grantLeft, { time: timeLeft(grantEndsAt) }),
                  kind: "good" as const,
                },
              }
            : {
                href: consoleUrl(`/support?school=${slug}`),
                chip: { text: t.needsGrant, kind: "info" as const },
              }),
        })),
        t.openSchoolSection,
      ),
      section(
        "account",
        [
          // TODO(FND-11): the two-factor page.
          item("twoFactor", "#", {
            chip: user?.twoFactor ? { text: t.on, kind: "good" } : undefined,
          }),
        ],
        t.accountSection,
      ),
    ];
  }

  const signOut: NavSection = {
    key: "signOut",
    items: [{ key: "signOut", label: t.signOut, action: "signOut", danger: true }],
  };
  const name = user?.name || user?.email.split("@")[0] || "";
  const pills = {
    reviewer: t.reviewer,
    school_admin: t.schoolAdmin,
    platform_admin: t.platformAdmin,
  } as const;
  const pillRole =
    role === "reviewer" || role === "school_admin" || role === "platform_admin" ? role : null;

  return {
    role,
    theme: platformTheme ? "platform" : "school",
    label: t.main,
    brand,
    links: links.filter((link) => opens(link.href)),
    // Alumni and school staff get the floating tab bar on phones (nav-bar.md §2a); staff see Me only when they
    // are also alumni, which opens() decides.
    tabs:
      role === "alumnus" || role === "reviewer" || role === "school_admin"
        ? tabsFor(links, t).filter((tab) => opens(tab.href))
        : [],
    pill: pillRole && { role: pillRole, label: pills[pillRole] },
    account: user && {
      name,
      email: user.email,
      initials: initialsOf(name),
      avatar:
        role === "platform_admin"
          ? "platform"
          : role === "reviewer" || role === "school_admin" || role === "invitee"
            ? "staff"
            : "alumni",
      status,
      buttonLabel: format(t.accountButton, { name }),
      menuLabel: t.accountMenu,
      sections: [...sections.filter((s) => s.items.length), signOut],
    },
    signIn: user ? null : { href: "/login", label: t.signIn },
    join: !user && school ? { href: "/join", label: t.joinNow } : null,
    language: {
      switchTo: input.locale === "fr" ? "en" : "fr",
      code: t.otherLanguageCode,
      name: t.otherLanguage,
    },
    signOutTo: school ? "/" : "/login",
    bell:
      (role === "alumnus" || role === "reviewer" || role === "school_admin") &&
      input.unread !== undefined
        ? {
            href: "/notifications",
            unread: input.unread,
            label: input.unread
              ? // The name says what the badge shows ("9+"), so it holds the visible text (WCAG 2.5.3).
                format(t.notificationsUnread, { count: input.unread > 9 ? "9+" : input.unread })
              : t.notifications,
          }
        : null,
    messages:
      (role === "alumnus" || role === "reviewer" || role === "school_admin") &&
      input.messages !== undefined
        ? {
            href: "/messages",
            unread: input.messages,
            label: input.messages
              ? format(t.messagesUnread, { count: input.messages > 9 ? "9+" : input.messages })
              : t.messages,
          }
        : null,
  };
}

const TAB_ICONS: Record<string, NavTab["icon"]> = {
  home: "home",
  directory: "directory",
  posts: "posts",
  school: "school",
  admin: "admin",
};

/** The links as tabs, in the same order, then Me. */
function tabsFor(links: NavLink[], t: NavStrings): NavTab[] {
  const short: Record<string, string> = { posts: t.postsTab };
  return [
    ...links.map((link) => ({
      ...link,
      icon: TAB_ICONS[link.key]!,
      short: short[link.key] ?? link.label,
    })),
    { key: "me", label: t.me, short: t.me, href: "/me", activeOn: ["/me"], icon: "me" as const },
  ];
}
