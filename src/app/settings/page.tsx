import { Bell, Download, Eye, KeyRound, Mail, MessageCircle, Trash2 } from "lucide-react";
import { requireAccess } from "@/lib/auth/account";
import { hasActiveProfile } from "@/lib/auth/home";
import { getServerTranslations } from "@/lib/i18n-server";
import { settingsGroups, settingsHref, type SettingsRowKey } from "@/lib/settings/rows";
import { schoolConfig } from "@/lib/tenant/config";
import { cn } from "@/lib/utils";
import { frame, pageTitle } from "@/components/alumni/parts";
import { menuChip } from "@/components/ui/menu";
import { LanguageRow } from "@/components/settings/LanguageRow";
import { SettingsGroup, SettingsLink } from "@/components/settings/SettingsRow";

// Settings (docs/design/settings.md): one page, opened from the account menu, whose rows open the settings screens
// that already exist. Each row shows only where its screen's guard lets the person in (settingsGroups).

export default async function SettingsPage() {
  const { supabase, school, user, state } = await requireAccess("/settings");
  const { locale, t: all } = await getServerTranslations();
  const t = all.settings;
  const [config, profile] = await Promise.all([
    schoolConfig(school.id),
    hasActiveProfile(state)
      ? supabase
          .from("alumni_profiles")
          .select("visibility")
          .eq("institution_id", school.id)
          .eq("user_id", user.id)
          .maybeSingle()
      : null,
  ]);
  const visibility = profile?.data?.visibility;
  const groups = settingsGroups(state, { messagesOn: !!config.messages?.enabled });

  const row = (key: SettingsRowKey) => {
    switch (key) {
      case "language":
        return (
          <LanguageRow
            switchTo={locale === "en" ? "fr" : "en"}
            label={t.language}
            hint={t.languageHint}
            chip={all.nav.languages}
          />
        );
      case "notifications":
        return (
          <SettingsLink
            href={settingsHref.notifications}
            icon={Bell}
            label={t.notifications}
            hint={t.notificationsHint}
          />
        );
      case "messages":
        return (
          <SettingsLink
            href={settingsHref.messages}
            icon={MessageCircle}
            label={t.messages}
            hint={t.messagesHint}
          />
        );
      case "email":
        return (
          <SettingsLink href={settingsHref.email} icon={Mail} label={t.email} hint={user.email} />
        );
      case "password":
        return (
          <SettingsLink
            href={settingsHref.password}
            icon={KeyRound}
            label={t.password}
            hint={t.passwordHint}
          />
        );
      case "whoCanSeeMe":
        return (
          <SettingsLink
            href={settingsHref.whoCanSeeMe}
            icon={Eye}
            label={t.whoCanSeeMe}
            chip={
              visibility && (
                <span className={menuChip({ kind: visibility === "members" ? "good" : "info" })}>
                  {visibility === "members" ? all.nav.visibleToMembers : all.nav.hidden}
                </span>
              )
            }
          />
        );
      case "downloadMyData":
        return (
          <SettingsLink
            href={settingsHref.downloadMyData}
            icon={Download}
            label={t.downloadMyData}
            hint={t.downloadHint}
          />
        );
      case "deleteProfile":
        return (
          <SettingsLink
            href={settingsHref.deleteProfile}
            icon={Trash2}
            label={t.deleteProfile}
            hint={t.deleteHint}
            danger
          />
        );
    }
  };

  return (
    <main className={cn(frame.stack, "max-w-[680px] pb-16")}>
      <div>
        <h1 className={pageTitle}>{t.title}</h1>
        <p className="mt-2 text-muted-foreground">{t.intro}</p>
      </div>
      {groups.map((group) => (
        <SettingsGroup key={group.key} title={t[group.key]}>
          {group.rows.map((key) => (
            <li key={key}>{row(key)}</li>
          ))}
        </SettingsGroup>
      ))}
    </main>
  );
}
