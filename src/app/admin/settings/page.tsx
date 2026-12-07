import Image from "next/image";
import { requireStaff } from "@/lib/auth/staff";
import { adminCopy, read } from "@/lib/admin/data";
import { contrastRatio } from "@/lib/admin/contrast";
import { DEFAULT_ACCENT, DEFAULT_PRIMARY } from "@/lib/theme";
import { schoolBranding } from "@/lib/school";
import { ActionForm } from "@/components/admin/ActionForm";
import { saveSettings } from "./actions";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Badge } from "@/components/ui/badge";
import { ui } from "@/components/admin/parts";
import { MessagesSwitches } from "@/components/messages/MessagesSwitches";
import { saveSchoolMessages } from "@/app/messages/actions";
import { getServerTranslations } from "@/lib/i18n-server";
export default async function Settings() {
  const { supabase, school } = await requireStaff("/admin/settings", "settings.manage");
  const { t } = await adminCopy();
  const { t: all } = await getServerTranslations();
  const settings = await read(
    supabase
      .from("institutions")
      .select(
        "email_display_name,reply_to_email,default_locale,branding,messages_enabled,alumni_messages_enabled",
      )
      .eq("id", school.id)
      .single(),
  );
  const branding =
    settings.branding && typeof settings.branding === "object" && !Array.isArray(settings.branding)
      ? settings.branding
      : {};
  const colours = [
    {
      label: t.primary,
      hex: typeof branding.primary_color === "string" ? branding.primary_color : DEFAULT_PRIMARY,
    },
    {
      label: t.accent,
      hex: typeof branding.accent_color === "string" ? branding.accent_color : DEFAULT_ACCENT,
    },
  ];
  const { logo } = schoolBranding({ ...school, branding: settings.branding });
  return (
    <>
      <div className={ui.shellTitle}>
        <div>
          <h1>{t.settings}</h1>
          <p>{t.settingsIntro}</p>
        </div>
      </div>
      <section className={ui.panel}>
        <h2>{t.branding}</h2>
        {logo && (
          <Image
            src={logo}
            alt={school.name}
            width={160}
            height={80}
            className="h-20 w-40 object-contain"
          />
        )}
        <div className={ui.formRow}>
          {colours.map((c) => {
            const ratio = contrastRatio(c.hex);
            return (
              <div key={c.label} className={ui.adminStack}>
                <label className={ui.field}>
                  {c.label}
                  <Input readOnly value={c.hex} />
                </label>
                <Badge
                  variant={ratio !== null && ratio >= 4.5 ? "success" : "warning"}
                  className="tabular-nums"
                >
                  {ratio !== null && ratio >= 4.5 ? t.contrastPass : t.contrastFail}
                  {ratio !== null ? " · " + ratio.toFixed(1) + ":1" : ""}
                </Badge>
              </div>
            );
          })}
        </div>
        {/* TODO: replace logo after storage uploads are implemented. Branding is read-only. */}
      </section>
      <section className={ui.panel}>
        <h2>{t.email}</h2>
        <ActionForm action={saveSettings} label={t.save} t={t}>
          <label className={ui.field}>
            {t.senderName}
            <Input name="sender" maxLength={120} defaultValue={settings.email_display_name ?? ""} />
          </label>
          <label className={ui.field}>
            {t.replyTo}
            <Input
              name="reply_to"
              type="email"
              maxLength={254}
              defaultValue={settings.reply_to_email ?? ""}
            />
          </label>
          <label className={ui.field}>
            {t.defaultLanguage}
            <NativeSelect name="locale" defaultValue={settings.default_locale}>
              <option value="en">{t.english}</option>
              <option value="fr">{t.french}</option>
            </NativeSelect>
          </label>
        </ActionForm>
      </section>
      <section className={ui.panel}>
        <h2>{all.messages.switches.title}</h2>
        <p className={ui.fieldHint}>{all.messages.switches.intro}</p>
        <MessagesSwitches
          initial={{
            messages: settings.messages_enabled,
            alumni: settings.alumni_messages_enabled,
          }}
          save={saveSchoolMessages}
          t={all.messages.switches}
          cancel={all.messages.cancel}
        />
      </section>
    </>
  );
}
