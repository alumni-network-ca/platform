import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database";
import { toSchoolTime } from "@/lib/posts/posts";
import type { EventFormValues } from "@/components/events/EventForm";
import { invitesOf, namesOf } from "./data";
import { yearsLabel, type EventKind, type EventRow } from "./events";

/** A blank form: a week from now at 7 p.m., for three hours. */
export function newEventValues(kind: EventKind, now: Date): EventFormValues {
  const start = new Date(now.getTime() + 7 * 86_400_000);
  const day = toSchoolTime(start).slice(0, 10);
  return {
    id: null,
    kind,
    status: null,
    title: "",
    description: "",
    startsAt: `${day}T19:00`,
    endsAt: `${day}T22:00`,
    online: false,
    placeName: "",
    placeAddress: "",
    onlineUrl: "",
    ticketUrl: "",
    capacity: "",
    audience: kind === "reunion" ? "years" : "school",
    years: "",
    organizers: [],
    invitees: [],
  };
}

/**
 * The form for an existing event, with its co-organizers (all but `self`) and invite list named. Someone whose
 * profile the viewer can't read shows as `privateLabel`, with no class.
 */
export async function eventValues(
  supabase: SupabaseClient<Database>,
  schoolId: string,
  event: EventRow,
  organizerIds: string[],
  self: string | null,
  privateLabel: string,
): Promise<EventFormValues> {
  const invited = event.audience === "invite" ? await invitesOf(supabase, event.id) : [];
  const others = organizerIds.filter((id) => id !== self);
  const names = await namesOf(supabase, schoolId, [...others, ...invited]);
  const person = (userId: string) => {
    const n = names.get(userId);
    return { userId, name: n?.name ?? privateLabel, gradYear: n?.gradYear ?? 0 };
  };
  return {
    id: event.id,
    kind: event.kind,
    status: event.status,
    title: event.title,
    description: event.description,
    startsAt: toSchoolTime(new Date(event.starts_at)),
    endsAt: toSchoolTime(new Date(event.ends_at)),
    online: !event.place_name && !!event.online_url,
    placeName: event.place_name ?? "",
    placeAddress: event.place_address ?? "",
    onlineUrl: event.online_url ?? "",
    ticketUrl: event.ticket_url ?? "",
    capacity: event.capacity ? String(event.capacity) : "",
    audience: event.audience,
    years: event.audience_years.length ? yearsLabel(event.audience_years).replace(/–/g, "-") : "",
    organizers: others.map(person),
    invitees: invited.map(person),
  };
}
