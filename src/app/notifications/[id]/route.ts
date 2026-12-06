import { NextResponse } from "next/server";
import { requireAccess } from "@/lib/auth/account";
import { isSitePath } from "@/lib/notifications/types";

// Opening a notification (docs/design/notifications.md §2): marks it read and goes to its page. Only the person's own
// notification can be read (RLS), and only a path on this site can be followed.

/** A relative redirect: the request URL here is the proxy's rewrite, not the school's address the person is on. */
function goTo(path: string) {
  return new NextResponse(null, {
    status: 303,
    headers: { Location: path, "Cache-Control": "no-store" },
  });
}

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, school } = await requireAccess("/notifications");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return goTo("/notifications");
  const { data } = await supabase
    .from("notifications")
    .select("link")
    .eq("id", id)
    .eq("institution_id", school.id)
    .maybeSingle();
  if (!data) return goTo("/notifications");
  await supabase.rpc("mark_notifications_read", { p_inst: school.id, p_ids: [id] });
  return goTo(isSitePath(data.link) ? data.link : "/notifications");
}
