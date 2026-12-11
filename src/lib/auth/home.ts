// Where each person belongs at a school (ADR 0014). Pure, so every state is unit-tested; the server reads the
// state in lib/auth/account.ts. The school is the one of the current address: a person's state at another
// school never matters here (DEC-13).
import type { Enums } from "@/lib/database";

export type AccountState = {
  /** The membership at this school, if any. */
  membership: { role: Enums<"member_role">; status: Enums<"member_status"> } | null;
  /** The person's own profile at this school, if any. */
  profile: { status: Enums<"profile_status">; onboardingComplete: boolean } | null;
  /** Status of the latest access request at this school, if any. */
  request: Enums<"request_status"> | null;
  /** A platform admin (ADR 0005): no access to a school's data without a support grant. */
  platformAdmin?: boolean;
  /** The role of an open staff invitation here for the account's email (my_staff_invitation), if any. */
  invitation?: Enums<"member_role"> | null;
};

const STAFF: Enums<"member_role">[] = ["school_admin", "reviewer"];

// Shared with the nav bar (lib/auth/nav.ts), so it offers exactly the pages these rules open.
export const isActiveMember = (s: AccountState) => s.membership?.status === "active";
export const isStaff = (s: AccountState) => isActiveMember(s) && STAFF.includes(s.membership!.role);
export const hasActiveProfile = (s: AccountState) =>
  isActiveMember(s) && s.profile?.status === "active";
const canUseDirectory = (s: AccountState) => hasActiveProfile(s) && s.profile!.onboardingComplete;

/** The page a signed-in person lands on at this school. */
export function homeFor(state: AccountState): string {
  if (isStaff(state)) return "/admin";
  if (isActiveMember(state)) {
    if (canUseDirectory(state)) return "/home";
    if (hasActiveProfile(state)) return "/onboarding";
    return "/account/suspended";
  }
  if (state.membership?.status === "suspended") return "/account/suspended";
  switch (state.request) {
    case "pending":
      return "/account/pending";
    case "needs_info":
      return "/account/needs-info";
    case "rejected":
      return "/account/rejected";
    default:
      // No relationship yet, a withdrawn request, or a revoked membership (self-deleted, removed staff). Someone
      // invited to the staff here finishes that invitation, even if signing in dropped the link (ADR 0016). A
      // platform admin with no role here gets a page about support access and the console, not the sign-up form.
      if (state.invitation) return "/staff/accept";
      return state.platformAdmin ? "/account/platform" : "/join";
  }
}

/** Whether a signed-in person may open a path at this school. Paths not listed here are open to anyone. */
export function canOpen(state: AccountState, path: string): boolean {
  const [pathname = "/"] = path.split(/[?#]/);
  const under = (prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);
  if (under("/home") || under("/directory") || under("/profile") || under("/school"))
    return canUseDirectory(state);
  // School posts (POST-03): alumni who use the network, and staff, who read posts like alumni.
  if (under("/posts")) return isStaff(state) || canUseDirectory(state);
  if (under("/admin")) return isStaff(state);
  // Notifications (ADR 0025) and messages (ADR 0026): every active member of this school, staff included. Whether
  // the school turned messages on is checked by the page and, for every read and write, by the database.
  if (under("/notifications") || under("/messages")) return isActiveMember(state);
  if (under("/onboarding") || under("/me")) return hasActiveProfile(state);
  // Sign-in settings are open to anyone signed in, whatever their state at this school.
  // The settings page (docs/design/settings.md) lists only the rows the person may open.
  if (pathname === "/account/email" || pathname === "/account/password" || pathname === "/settings")
    return true;
  // A platform admin with no role here may still sign up as a graduate of the school.
  if (pathname === "/join" && homeFor(state) === "/account/platform") return true;
  if (pathname === "/join/edit")
    return ["/account/pending", "/account/needs-info"].includes(homeFor(state));
  if (under("/account") || under("/join")) return homeFor(state) === pathname;
  return true;
}
