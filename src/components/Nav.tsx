import "server-only";
import type { User } from "@supabase/supabase-js";
import { rolePermissions } from "@/lib/auth/permissions";
import { getAccount } from "@/lib/auth/account";
import { canOpen, hasActiveProfile, isActiveMember, isStaff } from "@/lib/auth/home";
import { navModel, type NavInput } from "@/lib/auth/nav";
import { getPlatformAdmin } from "@/lib/auth/platform";
import { translations } from "@/lib/i18n";
import { getServerLocale } from "@/lib/i18n-server";
import { schoolToday } from "@/lib/posts/posts";
import { schoolBranding } from "@/lib/school";
import { hasSchoolPage, schoolPageFromRow } from "@/lib/school-page";
import { createClient } from "@/lib/supabase/server";
import { schoolConfig } from "@/lib/tenant/config";
import { getOrigin, getSchool, getSite } from "@/lib/tenant/server";
import { NavBar } from "./NavBar";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Reads = Omit<NavInput, "t" | "locale" | "origin">;

/**
 * The top bar of every page (docs/design/nav-bar.md). Who the person is here is read on the server, through
 * RLS, and passed to the client as a finished model: the browser never queries roles.
 */
export async function Nav() {
  const [school, locale, origin, site] = await Promise.all([
    getSchool(),
    getServerLocale(),
    getOrigin(),
    getSite(),
  ]);
  const reads = school ? await readSchool() : await readRoot();
  const t = translations[locale];
  return (
    <NavBar
      model={navModel({ ...reads, t: t.nav, locale, origin })}
      // The landing header only on the root domain, not on the console's overview, which is "/" too.
      platformLandingLabel={site === "root" ? t.schoolsLanding.label : undefined}
    />
  );
}

async function read<T>(query: PromiseLike<{ data: T; error: { message: string } | null }>) {
  const { data, error } = await query;
  if (error) throw new Error(`Could not load the nav bar: ${error.message}`);
  return data;
}

async function count(
  query: PromiseLike<{ count: number | null; error: { message: string } | null }>,
) {
  const { count, error } = await query;
  if (error) throw new Error(`Could not load the nav bar: ${error.message}`);
  return count ?? 0;
}

const person = (user: User, name: string | null) => ({
  name,
  email: user.email ?? "",
  twoFactor: user.factors?.some((factor) => factor.status === "verified") ?? false,
});

async function readSchool(): Promise<Reads> {
  const now = new Date();
  const { school, supabase, user, state } = await getAccount();
  const { shortName, logo } = schoolBranding(school);
  const site = { name: school.name, slug: school.slug, shortName, logo, replyTo: null };
  if (!user || !state) return { now, school: site, user: null, state: null };

  const staff = isStaff(state);
  const [
    profile,
    request,
    institution,
    permissions,
    pendingRequests,
    grant,
    schoolPage,
    livePosts,
    unread,
    messages,
  ] = await Promise.all([
    state.profile &&
      read(
        supabase
          .from("alumni_profiles")
          .select("first_name, last_name, preferred_name, grad_year, visibility")
          .eq("institution_id", school.id)
          .eq("user_id", user.id)
          .maybeSingle(),
      ),
    !state.profile &&
      state.request &&
      read(
        supabase
          .from("access_requests")
          .select("first_name, last_name")
          .eq("institution_id", school.id)
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ),
    // Members (and platform admins) may read the school's row, with its reply-to address; applicants may not.
    (isActiveMember(state) || state.platformAdmin) &&
      read(
        supabase.from("institutions").select("reply_to_email").eq("id", school.id).maybeSingle(),
      ),
    staff && rolePermissions(school.id, state.membership!.role),
    staff &&
      count(
        supabase
          .from("access_requests")
          .select("id", { count: "exact", head: true })
          .eq("institution_id", school.id)
          .eq("status", "pending"),
      ),
    state.platformAdmin &&
      read(
        supabase
          .from("platform_access_grants")
          .select("id")
          .eq("institution_id", school.id)
          .eq("user_id", user.id)
          .is("revoked_at", null)
          .gt("expires_at", now.toISOString())
          .limit(1)
          .maybeSingle(),
      ),
    // The School link shows only when the school filled in its page (RLS: members read their own school's).
    hasActiveProfile(state) &&
      read(supabase.from("school_pages").select("*").eq("institution_id", school.id).maybeSingle()),
    // The "Posts" link shows only while the school has a live post (POST-03). The read policy already hides
    // drafts from alumni; the filters keep a school admin, who may read drafts, to what alumni see.
    canOpen(state, "/posts") &&
      count(
        supabase
          .from("school_posts")
          .select("id", { count: "exact", head: true })
          .eq("institution_id", school.id)
          .eq("status", "published")
          .lte("publish_at", now.toISOString())
          .or(`ends_on.is.null,ends_on.gte.${schoolToday(now)}`),
      ),
    // The bell (ADR 0025): members only; the count reads the person's own rows.
    isActiveMember(state) && read(supabase.rpc("unread_notification_count", { p_inst: school.id })),
    // Messages (ADR 0026): members of a school that turned them on; conversations with something unread.
    isActiveMember(state) &&
      schoolConfig(school.id).then((config) =>
        config.messages?.enabled
          ? read(supabase.rpc("unread_conversation_count", { p_inst: school.id }))
          : undefined,
      ),
  ]);

  const named = profile || request;
  const metadataName = [user.user_metadata?.first_name, user.user_metadata?.last_name]
    .filter((part): part is string => typeof part === "string" && part.trim() !== "")
    .join(" ");
  const name = named
    ? `${(profile && profile.preferred_name) || named.first_name} ${named.last_name}`.trim()
    : metadataName || null;
  return {
    now,
    school: { ...site, replyTo: (institution && institution.reply_to_email) || null },
    user: person(user, name),
    state,
    profile: profile ? { gradYear: profile.grad_year, visibility: profile.visibility } : null,
    permissions: permissions || [],
    pendingRequests: pendingRequests || 0,
    schoolPage: hasSchoolPage(schoolPageFromRow(schoolPage || null)),
    platform: grant ? await readPlatform(supabase, user.id, now, true) : null,
    // Invited to the staff here (getAccount reads it for people with no membership or request yet).
    invitation: state.invitation ? { role: state.invitation } : null,
    // News & events (POST-03, EVT-08): while the school has a live post, and always for alumni and school admins,
    // who may plan an event there (ADR 0023). A reviewer sees it only for posts.
    hasPosts:
      !!livePosts ||
      (canOpen(state, "/posts") &&
        state.membership?.status === "active" &&
        state.membership.role !== "reviewer"),
    unread: isActiveMember(state) ? (unread as number) || 0 : undefined,
    messages: typeof messages === "number" ? messages : undefined,
  };
}

async function readRoot(): Promise<Reads> {
  const now = new Date();
  const admin = await getPlatformAdmin();
  if (admin) {
    return {
      now,
      school: null,
      state: null,
      user: person(admin.user, null),
      platform: await readPlatform(admin.supabase, admin.user.id, now, false),
    };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { now, school: null, state: null, user: user && person(user, null) };
}

/** Counts per school only (ADR 0005), plus the platform admin's own open grants. */
async function readPlatform(supabase: Supabase, userId: string, now: Date, grantHere: boolean) {
  const [summaries, grants] = await Promise.all([
    read(supabase.rpc("platform_school_summaries")),
    read(
      supabase
        .from("platform_access_grants")
        .select("institution_id, expires_at")
        .eq("user_id", userId)
        .is("revoked_at", null)
        .gt("expires_at", now.toISOString()),
    ),
  ]);
  const endsAt = new Map<string, string>();
  for (const grant of grants ?? []) {
    const known = endsAt.get(grant.institution_id);
    if (!known || grant.expires_at > known) endsAt.set(grant.institution_id, grant.expires_at);
  }
  return {
    grantHere,
    activeGrants: (summaries ?? []).reduce(
      (total, school) => total + Number(school.active_grants),
      0,
    ),
    // A suspended school's address answers 404, so only live schools can be opened.
    schools: (summaries ?? [])
      .filter((school) => school.status === "active")
      .map((school) => ({
        name: school.name,
        slug: school.slug,
        grantEndsAt: endsAt.get(school.id) ?? null,
      })),
  };
}
