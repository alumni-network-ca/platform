import { stopEmails } from "@/lib/email/unsubscribe";
import { unsubscribePaths } from "@/lib/notifications/types";
import { getSchool } from "@/lib/tenant/server";
import type { NotificationType } from "@/lib/notifications/types";

// "Stop these emails" (ADR 0025 amendment). Two callers: the unsubscribe page's button (a form post, sent back to
// the page) and mail apps' one-click unsubscribe (RFC 8058: a POST whose body is "List-Unsubscribe=One-Click",
// answered with a status only). Only a POST changes anything, so link scanners can't unsubscribe anyone.
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string; type: string }> },
) {
  const { token, type } = await params;
  const school = await getSchool();
  const stopped = school ? await stopEmails(token, type, school.id) : false;
  const body = await request.text().catch(() => "");
  if (body.includes("List-Unsubscribe=One-Click")) {
    return new Response(null, { status: stopped ? 200 : 404 });
  }
  // A relative redirect: the request URL is not the school's address the person is on.
  const page = unsubscribePaths(token, type as NotificationType).page;
  return new Response(null, {
    status: 303,
    headers: { Location: stopped ? `${page}?done=1` : page, "Cache-Control": "no-store" },
  });
}
