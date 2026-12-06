import "server-only";
import { NOTIFICATION_TYPES, type NotificationType } from "@/lib/notifications/types";
import { createAdminClient } from "@/lib/supabase/admin";

// Stopping a notification email from the email itself (ADR 0025 amendment). The link carries a random per-person
// token; these run as the server because the reader may not be signed in. A token from another school's email
// does nothing here: each school's address only handles its own.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parse(token: string, type: string): NotificationType | null {
  return UUID.test(token) && (NOTIFICATION_TYPES as readonly string[]).includes(type)
    ? (type as NotificationType)
    : null;
}

/** Whether this link's emails are still on ("on" / "off"), or null when the link doesn't work at this school. */
export async function emailChoice(
  token: string,
  type: string,
  schoolId: string,
): Promise<"on" | "off" | null> {
  const kind = parse(token, type);
  if (!kind) return null;
  const { data, error } = await createAdminClient().rpc("notification_email_link", {
    p_token: token,
    p_type: kind,
  });
  if (error) throw new Error(`[unsubscribe] lookup failed: ${error.code}`);
  const row = data?.[0];
  if (!row || row.institution_id !== schoolId) return null;
  return row.email ? "on" : "off";
}

/** Turns this link's emails off. False when the link doesn't work at this school. */
export async function stopEmails(token: string, type: string, schoolId: string): Promise<boolean> {
  if (!(await emailChoice(token, type, schoolId))) return false;
  const { data, error } = await createAdminClient().rpc("stop_notification_email", {
    p_token: token,
    p_type: type as NotificationType,
  });
  if (error) throw new Error(`[unsubscribe] stop failed: ${error.code}`);
  return data === true;
}
