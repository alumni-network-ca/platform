import { getAccount } from "@/lib/auth/account";
import { canOpen } from "@/lib/auth/home";
import { eventById } from "@/lib/events/data";
import { eventIcs } from "@/lib/events/events";
import { getOrigin } from "@/lib/tenant/server";
import { schoolUrl } from "@/lib/tenant/address";

// "Add to calendar" (EVT-05): the event as an .ics file. Only an event the signed-in person may read (RLS); anyone
// else gets a plain 404, like the page.

const missing = () => new Response(null, { status: 404 });

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return missing();
  const { supabase, school, user, state } = await getAccount();
  if (!user || !state || !canOpen(state, `/posts/events/${id}`)) return missing();
  const event = await eventById(supabase, school.id, id);
  if (!event || (event.status !== "published" && event.status !== "cancelled")) return missing();
  const origin = await getOrigin();
  const link = schoolUrl(origin, school.slug, `/posts/events/${id}`);
  const body = eventIcs(event, link, new URL(link).host);
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="event-${id.slice(0, 8)}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
