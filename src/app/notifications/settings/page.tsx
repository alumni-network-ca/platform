import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAccess } from "@/lib/auth/account";
import { hasActiveProfile, isStaff } from "@/lib/auth/home";
import { rolePermissions } from "@/lib/auth/permissions";
import { getServerTranslations } from "@/lib/i18n-server";
import { typesFor } from "@/lib/notifications/types";
import { schoolConfig } from "@/lib/tenant/config";
import { cn } from "@/lib/utils";
import { frame, pageTitle } from "@/components/alumni/parts";
import { NotificationSettings } from "@/components/notifications/NotificationSettings";

// Notification settings (docs/design/notifications.md §3): this device, an email and a push switch per type,
// and their devices at this school. Every read is the person's own (RLS); endpoints and keys are never read.

export default async function Settings() {
  const { supabase, school, state } = await requireAccess("/notifications/settings");
  const { locale, t } = await getServerTranslations();
  const permissions = isStaff(state)
    ? await rolePermissions(school.id, state.membership!.role)
    : [];
  const config = await schoolConfig(school.id);
  const types = typesFor({
    alumnus: hasActiveProfile(state),
    permissions,
    messages: config.messages,
  });
  const [settings, devices] = await Promise.all([
    supabase.rpc("my_notification_settings", { p_inst: school.id }),
    supabase
      .from("push_subscriptions")
      .select("id, label, created_at, last_success_at")
      .eq("institution_id", school.id)
      .order("created_at", { ascending: false }),
  ]);
  if (settings.error) throw new Error(`Could not load the settings: ${settings.error.message}`);
  if (devices.error) throw new Error(`Could not load the devices: ${devices.error.message}`);
  const byType = new Map((settings.data ?? []).map((row) => [row.type, row]));

  return (
    <main className={cn(frame.stack, "max-w-[760px] pb-16")}>
      <div>
        <Link
          href="/notifications"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft size={16} aria-hidden />
          {t.notifications.back}
        </Link>
        <h1 className={cn(pageTitle, "mt-2")}>{t.notifications.settingsTitle}</h1>
        <p className="mt-2 text-muted-foreground">{t.notifications.settingsIntro}</p>
      </div>
      <NotificationSettings
        institutionId={school.id}
        locale={locale}
        types={types.map((type) => ({
          type,
          push: byType.get(type)?.push ?? false,
          email: byType.get(type)?.email ?? null,
        }))}
        devices={devices.data ?? []}
      />
    </main>
  );
}
