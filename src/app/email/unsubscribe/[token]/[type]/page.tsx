import type { Metadata } from "next";
import Link from "next/link";
import { MailCheck, MailX } from "lucide-react";
import { emailChoice } from "@/lib/email/unsubscribe";
import { format } from "@/lib/i18n";
import { getServerTranslations } from "@/lib/i18n-server";
import { unsubscribePaths, type NotificationType } from "@/lib/notifications/types";
import { schoolBranding } from "@/lib/school";
import { getSchool } from "@/lib/tenant/server";
import { StatusPage } from "@/components/StatusPage";
import { Button } from "@/components/ui/button";

// "Stop these emails" from a notification email (docs/design/notifications.md §3, ADR 0025 amendment). No sign-in:
// the link's token is enough to turn that type's emails off, never on. Opening the page changes nothing; the button
// posts to the API route, which sends the person back here.

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  // The address holds the token: never pass it on.
  referrer: "no-referrer",
};

export default async function Unsubscribe({
  params,
  searchParams,
}: {
  params: Promise<{ token: string; type: string }>;
  searchParams: Promise<{ done?: string }>;
}) {
  const [{ token, type }, { done }] = await Promise.all([params, searchParams]);
  const school = await getSchool();
  const { t } = await getServerTranslations();
  const u = t.unsubscribe;
  const choice = school ? await emailChoice(token, type, school.id) : null;
  const settings = (
    <Button asChild variant="secondary">
      <Link href="/notifications/settings">{u.allSettings}</Link>
    </Button>
  );

  if (!school || !choice) {
    return (
      <StatusPage
        icon={MailX}
        eyebrow={t.notifications.settingsTitle}
        title={u.broken}
        actions={settings}
      >
        <p>{u.brokenBody}</p>
      </StatusPage>
    );
  }
  const label = t.notifications.types[type as NotificationType];
  const network = schoolBranding(school).networkName;
  if (choice === "off") {
    return (
      <StatusPage
        icon={MailCheck}
        eyebrow={network}
        title={done ? u.done : u.alreadyOff}
        actions={settings}
      />
    );
  }
  return (
    <StatusPage
      icon={MailX}
      eyebrow={network}
      title={u.title}
      actions={
        <>
          <form method="post" action={unsubscribePaths(token, type as NotificationType).action}>
            <Button type="submit">{u.confirm}</Button>
          </form>
          {settings}
        </>
      }
    >
      <p>{format(u.body, { type: label, network })}</p>
    </StatusPage>
  );
}
