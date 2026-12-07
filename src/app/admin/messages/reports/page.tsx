import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/staff";
import { getServerTranslations } from "@/lib/i18n-server";
import { format } from "@/lib/i18n";
import { schoolConfig } from "@/lib/tenant/config";
import { ui } from "@/components/admin/parts";
import { ReportActions } from "@/components/messages/ReportActions";
import { cn } from "@/lib/utils";
import { SCHOOL_TIME_ZONE } from "@/lib/posts/posts";

// Reported messages (docs/design/messages.md §7, ADR 0026). The only way staff see a conversation they are not
// in: the reported message and the ten before it. message_reports_queue checks messages.moderate.

type ContextRow = {
  id: string;
  sender_name: string;
  sent_as_school: boolean;
  body: string | null;
  system_event: string | null;
  created_at: string;
  reported: boolean;
};

export default async function MessageReports() {
  const { supabase, school } = await requireStaff("/admin/messages/reports", "messages.moderate");
  const { locale, t: all } = await getServerTranslations();
  const t = all.messages;
  if (!(await schoolConfig(school.id)).messages?.enabled) notFound();

  const { data, error } = await supabase.rpc("message_reports_queue", { p_inst: school.id });
  if (error) throw new Error(`Could not load the reports: ${error.message}`);
  const reports = data ?? [];
  const when = new Intl.DateTimeFormat(locale === "fr" ? "fr-CA" : "en-CA", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: SCHOOL_TIME_ZONE,
  });

  return (
    <>
      <div className={ui.shellTitle}>
        <div>
          <h1>{t.reports.title}</h1>
          <p>{t.reports.intro}</p>
        </div>
      </div>
      {reports.length === 0 ? (
        <section className={ui.panel}>
          <p>{t.reports.empty}</p>
        </section>
      ) : (
        reports.map((report) => {
          const context = (Array.isArray(report.context) ? report.context : []) as ContextRow[];
          return (
            <section key={report.id} className={ui.panel}>
              <h2>
                {report.conversation_kind === "group"
                  ? format(t.reports.inGroup, { name: report.conversation_name ?? "" })
                  : report.conversation_kind === "school"
                    ? t.reports.inSchool
                    : t.reports.inDirect}
              </h2>
              <p className={ui.fieldHint}>
                {format(t.reports.reportedBy, {
                  name: report.reporter_name || t.formerMember,
                  when: when.format(new Date(report.created_at)),
                })}
                {report.reason ? ` · ${format(t.reports.reason, { reason: report.reason })}` : ""}
              </p>
              <ol className="flex flex-col gap-1.5 rounded-lg border bg-muted/40 p-3 text-sm">
                {context
                  .filter((row) => !row.system_event)
                  .map((row) => (
                    <li
                      key={row.id}
                      className={cn(
                        "rounded-md px-2.5 py-1.5",
                        row.reported && "bg-destructive/10 ring-1 ring-destructive/40",
                      )}
                    >
                      {row.reported && (
                        <span className="mr-1.5 text-xs font-bold text-destructive uppercase">
                          {t.reports.reported}
                        </span>
                      )}
                      <span className="font-semibold">
                        {row.sent_as_school ? `${school.name} · ` : ""}
                        {row.sender_name || t.formerMember}:
                      </span>{" "}
                      <span className="whitespace-pre-wrap">
                        {row.body ?? <em className="text-muted-foreground">{t.deleted}</em>}
                      </span>
                    </li>
                  ))}
              </ol>
              <ReportActions
                report={report.id}
                group={report.conversation_kind === "group"}
                t={t.reports}
                errors={t.errors}
              />
            </section>
          );
        })
      )}
    </>
  );
}
