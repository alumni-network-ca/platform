import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/auth/platform";
import { schoolBranding } from "@/lib/school";
import { schoolUrl } from "@/lib/tenant/address";
import { getOrigin } from "@/lib/tenant/server";
import { StaffPanel, type Invitation, type StaffMember } from "./StaffPanel";
import { FeaturesForm } from "./FeaturesForm";
import { saveConsoleMessages } from "./actions";
import { MessagesSwitches } from "@/components/messages/MessagesSwitches";
import { FEATURES, hasFeature } from "@/lib/tenant/features";
import { translations } from "@/lib/i18n";
import { getServerLocale } from "@/lib/i18n-server";
import type { SchoolFeatures } from "@/lib/database";
import { BackArrow, ForwardArrow } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { ui } from "@/components/admin/parts";

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });

// S1.3 A school: its address, counts, staff and invitations, settings and features (SA-07). The launch checklist ("Open sign-ups") needs
// a school status for setup, which comes with SA-05.
export default async function SchoolPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase } = await requirePlatformAdmin(`/schools/${slug}`);
  const { data: school } = await supabase
    .from("institutions")
    .select(
      "id, name, slug, status, created_at, default_locale, reply_to_email, email_display_name, branding, features",
    )
    .eq("slug", slug)
    .maybeSingle();
  if (!school) notFound();

  const [summaries, staffList, invitations, created, admins, messages] = await Promise.all([
    supabase.rpc("platform_school_summaries"),
    supabase.rpc("platform_school_staff", { p_inst: school.id }),
    supabase
      .from("staff_invitations")
      .select("id, email, role, created_at, expires_at, accepted_at, revoked_at")
      .eq("institution_id", school.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("audit_log")
      .select("actor_user_id")
      .eq("institution_id", school.id)
      .eq("action", "school.created")
      .maybeSingle(),
    supabase.rpc("platform_admin_emails"),
    supabase.rpc("platform_school_messages", { p_inst: school.id }),
  ]);
  const counts = summaries.data?.find((s) => s.id === school.id);
  const creator = admins.data?.find((a) => a.user_id === created.data?.actor_user_id)?.email;
  // A server component renders once per request, so reading the clock here is deliberate.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const rows: Invitation[] = (invitations.data ?? []).map((i) => ({
    id: i.id,
    email: i.email,
    role: i.role,
    ...(i.accepted_at
      ? { status: "accepted" as const, when: day(i.accepted_at) }
      : i.revoked_at
        ? { status: "revoked" as const, when: day(i.revoked_at) }
        : Date.parse(i.expires_at) <= now
          ? { status: "expired" as const, when: day(i.expires_at) }
          : { status: "open" as const, when: `Sent ${day(i.created_at)}` }),
  }));
  const staff: StaffMember[] = (staffList.data ?? []).map((s) => ({
    id: s.user_id,
    name: s.name,
    email: s.email,
    role: s.role,
    joined: day(s.joined_at),
  }));
  const origin = await getOrigin();
  const address = schoolUrl(origin, school.slug);
  const { shortName } = schoolBranding({ ...school, branding: school.branding });
  const suspended = school.status === "suspended";
  const features = { features: school.features as SchoolFeatures };
  const enabled = FEATURES.filter((key) => hasFeature(features, key));
  const locale = await getServerLocale();
  const tf = translations[locale].consoleFeatures;
  const tm = translations[locale].messages;

  return (
    <>
      <Link className={ui.backLink} href="/">
        <BackArrow />
        Schools
      </Link>
      <div className={ui.shellTitle}>
        <div>
          <h1>{school.name}</h1>
          <p>
            <a href={address}>{new URL(address).host}</a> · created {day(school.created_at)}
            {creator ? ` by ${creator}` : ""}
          </p>
        </div>
        <Badge variant={suspended ? "destructive" : "success"}>
          {suspended ? "Suspended" : "Live"}
        </Badge>
      </div>

      <div className={ui.statGrid}>
        <div className={ui.statCard}>
          <span className={ui.statLabel}>Members</span>
          <span className={ui.statValue}>{counts?.members ?? 0}</span>
        </div>
        <div className={ui.statCard}>
          <span className={ui.statLabel}>Pending sign-ups</span>
          <span className={ui.statValue}>{counts?.pending_requests ?? 0}</span>
        </div>
        <div className={ui.statCard}>
          <span className={ui.statLabel}>Staff</span>
          <span className={ui.statValue}>{counts?.staff ?? 0}</span>
        </div>
        <div className={ui.statCard}>
          <span className={ui.statLabel}>Open support grants</span>
          <span className={ui.statValue}>{counts?.active_grants ?? 0}</span>
        </div>
      </div>

      <StaffPanel slug={school.slug} staff={staff} invitations={rows} />

      <div className={ui.panelGrid}>
        <section className={ui.panel}>
          <h2>Settings</h2>
          <p className={ui.fieldHint}>
            The school&apos;s admins change these on their Settings page.
          </p>
          <dl className={ui.detailList}>
            <dt>Network name</dt>
            <dd>{shortName} Alumni Network</dd>
            <dt>Default language</dt>
            <dd>{school.default_locale === "fr" ? "Français" : "English"}</dd>
            <dt>Email sender</dt>
            <dd>{school.email_display_name ?? "Not set"}</dd>
            <dt>Replies go to</dt>
            <dd>{school.reply_to_email ?? "Not set"}</dd>
          </dl>
        </section>
        <section className={ui.panel}>
          <h2>{tf.title}</h2>
          <p className={ui.fieldHint}>{tf.intro}</p>
          <FeaturesForm slug={school.slug} enabled={enabled} t={tf} />
        </section>
        <section className={ui.panel}>
          <h2>{tm.switches.title}</h2>
          <p className={ui.fieldHint}>{tm.switches.intro}</p>
          <MessagesSwitches
            initial={{
              messages: !!messages.data?.[0]?.messages_enabled,
              alumni: !!messages.data?.[0]?.alumni_messages_enabled,
            }}
            save={saveConsoleMessages.bind(null, school.slug)}
            t={tm.switches}
            cancel={tm.cancel}
          />
        </section>
        <section className={ui.panel}>
          <h2>Support and status</h2>
          <p>
            <Link href={`/support?school=${school.slug}`}>
              Open support access
              <ForwardArrow />
            </Link>
          </p>
          <p>
            <Link href={`/schools/${school.slug}/status`}>
              {suspended ? "Reactivate the school…" : "Suspend the school…"}
            </Link>
          </p>
        </section>
      </div>
    </>
  );
}
